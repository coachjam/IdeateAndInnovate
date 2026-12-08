import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { hasPermission, PERMISSIONS } from "@modules/administration/permissions";
import {
  deleteSiteFaq,
  getSiteSettings,
  listSiteFaqs,
  updateSiteSettings,
  upsertSiteFaq,
} from "@modules/content/service";
import {
  requireAnyPermission,
  requirePermission,
} from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const deleteFaqSchema = z.object({
  faqId: z.string().uuid(),
});

const PLATFORM_SETTINGS_FIELDS = new Set([
  "supportEmail",
  "supportWhatsapp",
  "defaultMinimumContributionKobo",
  "defaultCurrency",
]);

export async function GET() {
  try {
    await requireAnyPermission([
      PERMISSIONS.CONTENT_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const [settings, faqs] = await Promise.all([
      getSiteSettings(),
      listSiteFaqs(false),
    ]);
    return NextResponse.json({ ok: true, settings, faqs });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function PATCH(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requireAnyPermission([
      PERMISSIONS.CONTENT_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
    ]);
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      throw new ValidationError("Invalid settings payload.");
    }

    const keys = Object.keys(rawBody as Record<string, unknown>);
    const touchesPlatformSettings = keys.some(k => PLATFORM_SETTINGS_FIELDS.has(k));
    const touchesContentFields = keys.some(k => !PLATFORM_SETTINGS_FIELDS.has(k));

    if (
      touchesPlatformSettings &&
      !hasPermission(actor.permissions, PERMISSIONS.SETTINGS_MANAGE)
    ) {
      throw new PermissionDeniedError(
        `Missing required permission: ${PERMISSIONS.SETTINGS_MANAGE}`,
      );
    }
    if (
      touchesContentFields &&
      !hasPermission(actor.permissions, PERMISSIONS.CONTENT_MANAGE)
    ) {
      throw new PermissionDeniedError(
        `Missing required permission: ${PERMISSIONS.CONTENT_MANAGE}`,
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const settings = await updateSiteSettings({
      actor,
      payload: rawBody,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "content",
      action: "content.patch_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const ipHash = hashIpAddress(extractRequestIp(request));
    const faq = await upsertSiteFaq({
      actor,
      payload: rawBody,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, faq });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "content",
      action: "content.faq_post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function DELETE(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = deleteFaqSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid FAQ deletion payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    await deleteSiteFaq({
      actor,
      faqId: parsed.data.faqId,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "content",
      action: "content.faq_delete_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
