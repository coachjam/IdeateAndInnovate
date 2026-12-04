import "server-only";
import { cookies } from "next/headers";
import { COOKIE_NAME } from "../../shared/const";
import type { User } from "../../drizzle/schema";
import { verifyLocalSessionToken } from "../_core/sdk";

export type SafeSessionUser = Omit<User, "passwordHash">;

export function toSafeUser(user: User): SafeSessionUser {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export async function getServerSessionUser(): Promise<SafeSessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const user = await verifyLocalSessionToken(token);
    return toSafeUser(user);
  } catch {
    return null;
  }
}
