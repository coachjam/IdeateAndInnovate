import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "../../shared/const";
import { ForbiddenError } from "../../shared/_core/errors";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { getJwtSecretBytes } from "./authSecret";

export type AuthenticatedUser = User;

export async function verifyLocalSessionToken(token: string | undefined): Promise<AuthenticatedUser> {
  if (!token) throw ForbiddenError("Invalid session");
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), { algorithms: ["HS256"] });
    if (payload.appId !== "local" || typeof payload.openId !== "string") {
      throw new Error("Invalid local session");
    }
    const user = await db.getUserByOpenId(payload.openId);
    if (!user) throw new Error("User not found");
    return user;
  } catch {
    throw ForbiddenError("Invalid session");
  }
}

class LocalAuthSdk {
  async authenticateRequest(req: Request): Promise<AuthenticatedUser> {
    const cookieHeader = req.headers.get("cookie") ?? "";
    const cookies = parseCookieHeader(cookieHeader);
    const authHeader = req.headers.get("authorization");
    const token =
      cookies[COOKIE_NAME] ||
      (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined);
    return verifyLocalSessionToken(token);
  }
}

export const sdk = new LocalAuthSdk();
