import crypto from "node:crypto";
import { getCanonicalEnv } from "../config/env";
import { ValidationError, ConfigurationError } from "../errors";

export const APP_ID = process.env.APPLET_ID || "b40079ee-3b8a-41d9-b35e-5ba8e46f077a";
export const APP_NAME = "IDEATE & INNOVATE";
export const APP_SLUG = "ideate-and-innovate";

export type InitializePaymentInput = {
  reference: string;
  email: string;
  amountMinor: number;
  currency?: string;
  callbackUrl: string;
  splitCode?: string | null;
  metadata?: Record<string, unknown>;
};

export type InitializePaymentResult = {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
  splitCodeUsed?: string | null;
};

export type VerifyPaymentResult = {
  reference: string;
  amountMinor: number;
  currency: string;
  status: "success" | "failed" | "abandoned" | "pending";
  customerEmail: string;
  appId?: string;
  applicationId?: string;
  splitCode?: string;
  rawResponse: Record<string, unknown>;
  verifiedAt: Date;
};

export type WebhookEndpointSyncResult = {
  success: boolean;
  urlCode: string | null;
  apiSyncStatus: "synced" | "manual_dashboard_required" | "failed" | "not_attempted";
  message: string;
};

export type WebhookReachabilityResult = {
  reachable: boolean;
  statusCode?: number;
  latencyMs: number;
  error?: string;
};

export function isValidSplitCode(code: string | null | undefined): boolean {
  if (!code || !code.trim()) return true;
  return /^SPL_[a-zA-Z0-9]+$/.test(code.trim());
}

export function isValidHttpUrl(urlString: string | null | undefined, requireHttps = false): boolean {
  if (!urlString || !urlString.trim()) return false;
  try {
    const parsed = new URL(urlString.trim());
    if (requireHttps) {
      return parsed.protocol === "https:";
    }
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export interface PaymentProviderAdapter {
  initializePayment(input: InitializePaymentInput): Promise<InitializePaymentResult>;
  verifyPayment(reference: string): Promise<VerifyPaymentResult>;
  verifyWebhook(rawBody: string, signatureHeader: string | null): boolean;
  syncWebhookEndpoint?(url: string): Promise<WebhookEndpointSyncResult>;
  checkWebhookReachable(url: string): Promise<WebhookReachabilityResult>;
}

export class PaystackAdapter implements PaymentProviderAdapter {
  getSecretKey(): string {
    const secret = process.env.PAYSTACK_SECRET_KEY || "";
    if (!secret) {
      throw new ConfigurationError("PAYSTACK_SECRET_KEY is not configured.");
    }
    return secret;
  }

  getEnvironmentMode(): "test" | "live" {
    const key = process.env.PAYSTACK_SECRET_KEY || "";
    return key.startsWith("sk_live_") ? "live" : "test";
  }

  getMaskedSecretKey(): string {
    const key = process.env.PAYSTACK_SECRET_KEY || "";
    if (!key) return "Not configured";
    if (key.length <= 10) return "••••••••";
    const prefix = key.slice(0, 8);
    const suffix = key.slice(-4);
    return `${prefix}••••••••${suffix}`;
  }

  async initializePayment(input: InitializePaymentInput): Promise<InitializePaymentResult> {
    const secretKey = this.getSecretKey();
    const currency = input.currency || "NGN";

    // Format & validate split code if supplied
    const splitCode = input.splitCode?.trim() || null;
    if (splitCode && !isValidSplitCode(splitCode)) {
      throw new ValidationError(
        `Invalid Paystack split code format: "${splitCode}". Split code must start with "SPL_" followed by alphanumeric characters.`,
      );
    }

    // Merge permanent application identity into metadata
    const metadata: Record<string, unknown> = {
      ...(input.metadata || {}),
      app_id: APP_ID,
      app_name: APP_NAME,
      app_slug: APP_SLUG,
      reference: input.reference,
    };

    const requestPayload: Record<string, unknown> = {
      reference: input.reference,
      email: input.email,
      amount: input.amountMinor,
      currency,
      callback_url: input.callbackUrl,
      metadata,
    };

    // Include split code only when non-empty
    if (splitCode) {
      requestPayload.split_code = splitCode;
    }

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestPayload),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.status) {
      const msg = data?.message || response.statusText || "Unknown Paystack initialization error";
      throw new ValidationError(`Paystack initialization failed: ${msg}`);
    }

    return {
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      reference: data.data.reference,
      splitCodeUsed: splitCode,
    };
  }

  async verifyPayment(reference: string): Promise<VerifyPaymentResult> {
    const secretKey = this.getSecretKey();
    const encodedRef = encodeURIComponent(reference);

    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodedRef}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.status) {
      throw new ValidationError(
        `Paystack verification failed: ${data?.message || response.statusText || "Transaction not found"}`,
      );
    }

    const tx = data.data;
    const paystackStatus = tx.status as string; // 'success', 'failed', 'abandoned', etc.
    let status: VerifyPaymentResult["status"] = "pending";
    if (paystackStatus === "success") status = "success";
    else if (paystackStatus === "failed") status = "failed";
    else if (paystackStatus === "abandoned") status = "abandoned";

    const meta = (tx.metadata || {}) as Record<string, unknown>;

    return {
      reference: tx.reference,
      amountMinor: Number(tx.amount),
      currency: (tx.currency || "NGN").toUpperCase(),
      status,
      customerEmail: tx.customer?.email || "",
      appId: typeof meta.app_id === "string" ? meta.app_id : undefined,
      applicationId: typeof meta.applicationId === "string" ? meta.applicationId : undefined,
      splitCode: tx.split?.split_code || undefined,
      rawResponse: tx,
      verifiedAt: new Date(tx.paid_at || Date.now()),
    };
  }

  verifyWebhook(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY || "";
      if (!secretKey) return false;

      const hash = crypto
        .createHmac("sha512", secretKey)
        .update(rawBody, "utf8")
        .digest("hex");

      const hashBuffer = Buffer.from(hash, "utf8");
      const signatureBuffer = Buffer.from(signatureHeader, "utf8");

      if (hashBuffer.length !== signatureBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(hashBuffer, signatureBuffer);
    } catch {
      return false;
    }
  }

  async syncWebhookEndpoint(url: string): Promise<WebhookEndpointSyncResult> {
    try {
      const secretKey = this.getSecretKey();

      // Paystack Multiple Webhook Endpoints API (Pilot/Beta feature)
      // POST https://api.paystack.co/webhook/endpoint
      const response = await fetch("https://api.paystack.co/webhook/endpoint", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url }),
      });

      const data = await response.json().catch(() => null);

      if (response.ok && data?.status && data?.data) {
        return {
          success: true,
          urlCode: data.data.endpoint_id || data.data.url_code || data.data.id || null,
          apiSyncStatus: "synced",
          message: "Webhook endpoint successfully registered with Paystack API.",
        };
      }

      // If endpoint returns 404, 403, or error indicating the pilot feature is not enabled for this account
      return {
        success: false,
        urlCode: null,
        apiSyncStatus: "manual_dashboard_required",
        message:
          "Paystack multiple-webhook endpoint API is currently a pilot feature and not enabled for this account. Saved locally. Please also set this URL in your Paystack Dashboard (Settings → Webhooks).",
      };
    } catch (err: any) {
      return {
        success: false,
        urlCode: null,
        apiSyncStatus: "manual_dashboard_required",
        message: `Saved locally. Paystack endpoint sync was skipped: ${err?.message || "pilot API unreachable"}. Please set this URL in your Paystack Dashboard.`,
      };
    }
  }

  async checkWebhookReachable(url: string): Promise<WebhookReachabilityResult> {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      // Perform a reachability ping
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Paystack-Webhook-Reachability/1.0",
          "x-paystack-signature": "ping_signature_reachability_check",
        },
        body: JSON.stringify({ ping: true, checkAt: new Date().toISOString() }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - start;

      // An active webhook endpoint returns either 200 (if acknowledging reachability)
      // or 401 (signature validation failure), which proves the endpoint exists and is reachable.
      // 500, 502, 504, 404 indicate endpoint issues.
      const reachable = response.status === 200 || response.status === 401;

      return {
        reachable,
        statusCode: response.status,
        latencyMs,
        error: reachable ? undefined : `Endpoint responded with unexpected HTTP ${response.status}`,
      };
    } catch (err: any) {
      return {
        reachable: false,
        latencyMs: Date.now() - start,
        error: err.name === "AbortError" ? "Reachability check timed out after 6 seconds" : err.message,
      };
    }
  }
}

export const paystackAdapter = new PaystackAdapter();
