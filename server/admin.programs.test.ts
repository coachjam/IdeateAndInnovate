import { describe, expect, it } from "vitest";
import { appRouter } from "./routers.js";
import type { TrpcContext } from "./_core/context.js";

const contextFor = (role: "admin" | "user"): TrpcContext => ({
  user: {
    id: 1,
    openId: "t",
    email: "t@example.com",
    name: "T",
    passwordHash: null,
    loginMethod: "test",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  },
  req: new Request("https://example.com/api/trpc/admin.createProgram"),
  resHeaders: new Headers(),
});

describe("admin program procedures", () => {
  it("rejects non-admin users", async () => {
    const caller = appRouter.createCaller(contextFor("user"));
    await expect(
      caller.admin.createProgram({ slug: "x", title: "X" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.admin.setProgramPublished({ id: 1, published: true }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.admin.saveCommunityLink({
        key: "wa",
        label: "WA",
        platform: "whatsapp",
        url: "https://example.com",
        isActive: true,
        displayOrder: 0,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects invalid slugs before touching the database", async () => {
    const caller = appRouter.createCaller(contextFor("admin"));
    await expect(
      caller.admin.createProgram({ slug: "Bad Slug!", title: "X" }),
    ).rejects.toThrow();
  });
});
