import crypto from "node:crypto";
import { SignJWT } from "jose";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { COOKIE_NAME, ONE_YEAR_MS } from "../shared/const.js";
import { getJwtSecretBytes } from "./_core/authSecret.js";
import { getSessionCookieOptions } from "./_core/cookies.js";

export const localPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(200);

export const localEmailSchema = z
  .string()
  .trim()
  .email()
  .max(320)
  .transform(value => value.toLowerCase());

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, encoded: string) {
  const [algorithm, salt, expected] = encoded.split(":");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  const actualBuf = Buffer.from(actual, "hex");
  const expectedBuf = Buffer.from(expected, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function createLocalSessionToken(openId: string, name: string) {
  return new SignJWT({ openId, appId: "local", name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1y")
    .sign(getJwtSecretBytes());
}

export function applySessionCookie(
  response: NextResponse,
  request: Request,
  token: string,
) {
  const opts = getSessionCookieOptions(request);
  response.cookies.set(COOKIE_NAME, token, {
    ...opts,
    maxAge: Math.floor(ONE_YEAR_MS / 1000),
  });
}

export function clearSessionCookie(response: NextResponse, request: Request) {
  const opts = getSessionCookieOptions(request);
  response.cookies.set(COOKIE_NAME, "", {
    ...opts,
    maxAge: -1,
  });
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let targetHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!targetHost) {
    try {
      targetHost = new URL(request.url).host;
    } catch {
      return false;
    }
  }
  if (!targetHost) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === targetHost.split(",")[0].trim().toLowerCase();
  } catch {
    return false;
  }
}
