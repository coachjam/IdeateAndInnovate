import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { safeAdminReturnTo } from "@shared/const";
import { signupWithAdminInvite } from "@server/db";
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

const signupSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: localEmailSchema,
  password: localPasswordSchema,
  inviteToken: z.string().min(32).max(128),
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

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid signup details" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { name, email, password, inviteToken } = parsed.data;
  try {
    const result = await signupWithAdminInvite({
      openId: `local:${crypto.randomUUID()}`,
      name,
      email,
      passwordHash: hashPassword(password),
      inviteToken,
    });

    if (!result.ok) {
      if (result.code === "EMAIL_EXISTS") {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json(
        { error: "This invitation is invalid, expired, revoked, or already used" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const token = await createLocalSessionToken(
      result.user.openId,
      result.user.name ?? email,
    );
    const response = NextResponse.json(
      { success: true, returnTo: safeAdminReturnTo("/admin") },
      { headers: { "Cache-Control": "no-store" } },
    );
    applySessionCookie(response, request, token);
    return response;
  } catch (error) {
    console.error("[Local auth] signup failed", error);
    return NextResponse.json(
      { error: "Unable to create account" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
