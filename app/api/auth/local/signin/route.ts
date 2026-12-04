import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserByEmail, touchUser } from "@server/db";
import {
  applySessionCookie,
  createLocalSessionToken,
  isSameOriginRequest,
  localEmailSchema,
  localPasswordSchema,
  verifyPassword,
} from "@server/local-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signinSchema = z.object({
  email: localEmailSchema,
  password: localPasswordSchema,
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

  const parsed = signinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email and password" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const user = await getUserByEmail(parsed.data.email);
    if (!user?.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    await touchUser(user.id);
    const token = await createLocalSessionToken(
      user.openId,
      user.name ?? user.email ?? "User",
    );
    const response = NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    applySessionCookie(response, request, token);
    return response;
  } catch (error) {
    console.error("[Local auth] signin failed", error);
    return NextResponse.json(
      { error: "Unable to sign in" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
