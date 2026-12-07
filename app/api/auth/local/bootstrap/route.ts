import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { safeAdminReturnTo } from "@shared/const";
import {
  getValidatedBootstrapAdminToken,
  verifyBootstrapSetupToken,
} from "@server/_core/authSecret";
import { countUsers, createLocalUser } from "@server/db";
import {
  applySessionCookie,
  createLocalSessionToken,
  hashPassword,
  isSameOriginRequest,
  localEmailSchema,
  localPasswordSchema,
} from "@server/local-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bootstrapSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: localEmailSchema,
  password: localPasswordSchema,
  setupToken: z.string().trim().min(1).max(256).optional(),
});

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = bootstrapSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid administrator details" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const tokenConfig = getValidatedBootstrapAdminToken();
  if (tokenConfig.configured) {
    if (!tokenConfig.valid) {
      return NextResponse.json(
        { error: tokenConfig.error },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!verifyBootstrapSetupToken(parsed.data.setupToken, tokenConfig.token)) {
      return NextResponse.json(
        { error: "A valid bootstrap setup token is required." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  try {
    if ((await countUsers()) !== 0) {
      return NextResponse.json(
        { error: "Initial administrator setup has already been completed" },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }

    const user = await createLocalUser({
      openId: `local:${crypto.randomUUID()}`,
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      role: "admin",
    });

    const token = await createLocalSessionToken(
      user.openId,
      user.name ?? user.email ?? "Administrator",
    );
    const response = NextResponse.json(
      { success: true, returnTo: safeAdminReturnTo("/admin") },
      { headers: { "Cache-Control": "no-store" } },
    );
    applySessionCookie(response, request, token);
    return response;
  } catch (error) {
    console.error("[Local auth] bootstrap failed", error);
    return NextResponse.json(
      { error: "Unable to create initial administrator" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
