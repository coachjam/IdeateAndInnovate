import { describe, expect, it } from "vitest";
import { appRouter } from "./routers.js";
import { COOKIE_NAME } from "../shared/const.js";
import type { TrpcContext } from "./_core/context.js";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(): { ctx: TrpcContext } {
  const user: AuthenticatedUser = {
    id: 1,
    openId: "sample-user",
    email: "sample@example.com",
    name: "Sample User",
    passwordHash: null,
    loginMethod: "local",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: new Request("https://example.com/api/trpc/auth.logout", {
      method: "POST",
      headers: { "x-forwarded-proto": "https" },
    }),
    resHeaders: new Headers(),
  };

  return { ctx };
}

describe("auth.logout", () => {
  it("clears the session cookie via Set-Cookie header and reports success", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.auth.logout();

    expect(result).toEqual({ success: true });
    const setCookie = ctx.resHeaders.get("Set-Cookie") ?? "";
    expect(setCookie).toContain(`${COOKIE_NAME}=`);
    expect(setCookie).toContain("Max-Age=-1");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("SameSite=None");
    expect(setCookie).toContain("Secure");
  });
});
