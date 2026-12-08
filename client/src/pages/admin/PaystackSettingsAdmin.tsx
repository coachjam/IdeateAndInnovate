"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Split,
  Webhook,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { PaymentSettingsDTO } from "@src/shared/db/schema/iiPhase7";
import { Btn, Loading, Section, Text } from "./ui";

export default function PaystackSettingsAdmin() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testingReachability, setTestingReachability] = useState(false);
  const [settings, setSettings] = useState<PaymentSettingsDTO | null>(null);

  // Form states
  const [webhookUrl, setWebhookUrl] = useState("");
  const [fallbackCallbackUrl, setFallbackCallbackUrl] = useState("");
  const [splitCode, setSplitCode] = useState("");
  const [reachabilityFeedback, setReachabilityFeedback] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/payments/settings", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load payment settings.");
      }
      const s = data.settings as PaymentSettingsDTO;
      setSettings(s);
      setWebhookUrl(s.webhookUrl || "");
      setFallbackCallbackUrl(s.fallbackCallbackUrl || "");
      setSplitCode(s.splitCode || "");
    } catch (e: any) {
      toast.error(e?.message || "Could not load Paystack settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    setBusy(true);
    setReachabilityFeedback(null);
    try {
      if (splitCode.trim() && !/^SPL_[a-zA-Z0-9]+$/.test(splitCode.trim())) {
        throw new Error('Split code must begin with "SPL_" followed by alphanumeric characters.');
      }

      const res = await fetch("/api/admin/payments/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim() || null,
          fallbackCallbackUrl: fallbackCallbackUrl.trim() || null,
          splitCode: splitCode.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update payment settings.");
      }

      toast.success("Paystack payment settings saved.");
      if (data.apiSyncMessage) {
        toast.info(data.apiSyncMessage);
      }
      if (data.reachabilityNotice) {
        toast.warning(data.reachabilityNotice);
      }

      await loadSettings();
    } catch (e: any) {
      toast.error(e?.message || "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleTestReachability = async () => {
    setTestingReachability(true);
    setReachabilityFeedback(null);
    try {
      const res = await fetch("/api/admin/payments/settings/test-endpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ url: webhookUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Reachability test failed.");
      }

      const r = data.reachability;
      if (r.reachable) {
        const msg = `Webhook endpoint is reachable (${r.latencyMs}ms response).`;
        setReachabilityFeedback(msg);
        toast.success(msg);
      } else {
        const msg = `Webhook endpoint is not reachable: ${r.error || `HTTP ${r.statusCode}`}`;
        setReachabilityFeedback(msg);
        toast.error(msg);
      }
      await loadSettings();
    } catch (e: any) {
      const msg = e?.message || "Reachability check failed.";
      setReachabilityFeedback(msg);
      toast.error(msg);
    } finally {
      setTestingReachability(false);
    }
  };

  if (loading) return <Loading />;

  const isLive = settings?.environmentMode === "live";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Financial Infrastructure
          </div>
          <h1 className="ii-heading font-display mt-2 flex items-center gap-3 text-3xl font-semibold sm:text-4xl">
            <Webhook className="ii-text-accent h-7 w-7" /> Paystack Gateway &amp; Settlements
          </h1>
          <p className="ii-text-muted mt-2 text-sm max-w-2xl">
            Configure secure webhook event delivery, default redirect callbacks, revenue split codes,
            and settlement parameters for IDEATE &amp; INNOVATE partnerships.
          </p>
        </div>
        <Btn busy={busy} onClick={handleSave}>
          <Save className="h-4 w-4" /> Save Configuration
        </Btn>
      </div>

      {/* Environment & Credentials Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="glass rounded-2xl p-5 border">
          <div className="ii-text-subtle text-xs uppercase tracking-wider font-semibold">Gateway Environment</div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                isLive
                  ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-600 border border-amber-500/30"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isLive ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`} />
              {isLive ? "Live Mode" : "Test Mode"}
            </span>
          </div>
          <p className="ii-text-muted mt-2 text-xs">
            {isLive
              ? "Transactions process real monetary charges."
              : "Using test API credentials. No real funds are debited."}
          </p>
        </div>

        <div className="glass rounded-2xl p-5 border">
          <div className="ii-text-subtle text-xs uppercase tracking-wider font-semibold">Secret Key Protection</div>
          <div className="mt-3 flex items-center gap-2">
            <KeyRound className="ii-text-accent h-4 w-4" />
            <code className="text-xs font-mono ii-text font-semibold">{settings?.maskedSecretKey}</code>
          </div>
          <p className="ii-text-muted mt-2 text-xs">
            Secret keys are secured server-side in Google AI Studio environment secrets and never transmitted to the browser.
          </p>
        </div>

        <div className="glass rounded-2xl p-5 border sm:col-span-2 lg:col-span-1">
          <div className="ii-text-subtle text-xs uppercase tracking-wider font-semibold">Webhook Status</div>
          <div className="mt-3 flex items-center gap-2">
            {settings?.lastWebhookCheckStatus === "reachable" ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Endpoint Reachable
              </span>
            ) : settings?.lastWebhookCheckStatus === "unreachable" ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <XCircle className="h-4 w-4" /> Endpoint Unreachable
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold ii-text-muted">
                <AlertCircle className="h-4 w-4" /> Untested
              </span>
            )}
          </div>
          <p className="ii-text-muted mt-2 text-xs">
            {settings?.lastWebhookCheckAt
              ? `Last checked ${new Date(settings.lastWebhookCheckAt).toLocaleTimeString()}`
              : "Perform a reachability check below to verify endpoint health."}
          </p>
        </div>
      </div>

      {/* Webhook Configuration Section */}
      <Section title="1. Webhook Endpoint Configuration">
        <p className="ii-text-muted text-xs leading-relaxed mb-4">
          Paystack sends asynchronous HTTP POST notifications when a transaction succeeds, fails, or is abandoned.
          All incoming webhooks are validated with an HMAC SHA-512 signature against the raw request body.
        </p>

        <div className="space-y-4">
          <Text
            label="Webhook URL"
            value={webhookUrl}
            onChange={setWebhookUrl}
            placeholder="https://yourdomain.com/api/webhooks/paystack"
            hint="Must be an HTTPS URL in production. The endpoint will verify transactions and prevent duplicates."
          />

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={testingReachability || !webhookUrl.trim()}
              onClick={handleTestReachability}
              className="ii-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testingReachability ? "animate-spin" : ""}`} />
              {testingReachability ? "Testing Reachability…" : "Test Endpoint Reachability"}
            </button>

            {reachabilityFeedback && (
              <span className="text-xs font-medium ii-text-accent">
                {reachabilityFeedback}
              </span>
            )}
          </div>

          <div className="ii-surface-subtle ii-border rounded-xl border p-4 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold ii-text">
              <ShieldCheck className="h-4 w-4 ii-text-accent" />
              Paystack Dashboard Webhooks Note
            </div>
            <p className="ii-text-muted leading-relaxed">
              Paystack's multiple-webhook-endpoint API is currently documented as a pilot feature. If your Paystack
              merchant tier does not have the endpoint API enabled, saving here retains your system's canonical URL.
              Be sure to also copy this URL into your{" "}
              <a
                href="https://dashboard.paystack.com/#/settings/developer"
                target="_blank"
                rel="noreferrer"
                className="ii-text-accent underline font-medium inline-flex items-center gap-1"
              >
                Paystack Dashboard (Settings → Preferences / Webhooks)
                <ExternalLink className="h-3 w-3 inline" />
              </a>
              .
            </p>
          </div>
        </div>
      </Section>

      {/* Fallback Callback URL */}
      <Section title="2. Fallback Redirect Callback URL">
        <p className="ii-text-muted text-xs leading-relaxed mb-4">
          After a user completes payment on the Paystack checkout page, they are redirected back to your application.
          If a transaction does not specify its own custom return URL, this fallback URL is used.
        </p>

        <Text
          label="Fallback Callback URL"
          value={fallbackCallbackUrl}
          onChange={setFallbackCallbackUrl}
          placeholder="https://yourdomain.com/partner-with-us/status"
          hint="Redirect destinations verify payment on return via reference lookup and never trust query parameters alone."
        />
      </Section>

      {/* Split Code Configuration */}
      <Section title="3. Paystack Split Code (Revenue Sharing)">
        <p className="ii-text-muted text-xs leading-relaxed mb-4">
          If your organisation utilizes Paystack Transaction Splits to automatically split partnership receipts
          across designated bank accounts or subaccounts, configure your split code here.
        </p>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
            <div className="flex-1 w-full">
              <Text
                label="Split Code"
                value={splitCode}
                onChange={setSplitCode}
                placeholder="SPL_xxxxxxxxxxxx"
                hint='Format: "SPL_" followed by alphanumeric characters. Leave blank for direct standard merchant settlement.'
              />
            </div>
            {splitCode && (
              <button
                type="button"
                onClick={() => setSplitCode("")}
                className="ii-btn-secondary rounded-xl px-3 py-2.5 text-xs font-semibold whitespace-nowrap"
              >
                Clear Split Code
              </button>
            )}
          </div>

          <div className="ii-surface-subtle ii-border rounded-xl border p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold ii-text">
              <Split className="h-4 w-4 ii-text-accent" />
              Split Code Rules &amp; Safeguards
            </div>
            <ul className="list-disc list-inside mt-2 space-y-1 ii-text-muted leading-relaxed">
              <li>When a split code is present, it is attached to newly initialized partnership payments.</li>
              <li>If the split code field is empty, transactions settle 100% to the main account without sending a split code.</li>
              <li>Only valid split codes created in your Paystack dashboard will be accepted by the Paystack API.</li>
            </ul>
          </div>
        </div>
      </Section>

      {/* Application Identity Metadata Safeguards */}
      <Section title="4. Application Identity &amp; Multi-Tenant Safeguards">
        <div className="space-y-3 text-xs leading-relaxed ii-text-muted">
          <p>
            Every transaction initialized by this application automatically embeds permanent identification metadata:
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="ii-surface-subtle rounded-xl p-3 border">
              <span className="font-semibold block ii-text">Application ID:</span>
              <code className="font-mono text-[11px] break-all">{settings?.id || "b40079ee-3b8a-41d9-b35e-5ba8e46f077a"}</code>
            </div>
            <div className="ii-surface-subtle rounded-xl p-3 border">
              <span className="font-semibold block ii-text">Application Name:</span>
              <span className="font-medium">IDEATE &amp; INNOVATE</span>
            </div>
          </div>
          <p>
            When incoming webhooks arrive at this application, the webhook handler verifies the permanent application identity
            and payment reference. Events belonging to other applications sharing the same Paystack account are safely ignored
            with HTTP 200 without modifying any database records.
          </p>
        </div>
      </Section>
    </div>
  );
}
