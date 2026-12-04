import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { createContext } from "@server/_core/context";
import { ensureDefaults } from "@server/db";
import { appRouter } from "@server/routers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let defaultsPromise: Promise<void> | null = null;
function ensureDefaultsOnce(): Promise<void> {
  if (!defaultsPromise) {
    defaultsPromise = ensureDefaults().catch(err => {
      defaultsPromise = null;
      console.error("[ensureDefaults] failed:", err);
    });
  }
  return defaultsPromise;
}

async function handler(request: Request) {
  await ensureDefaultsOnce();

  const response = await fetchRequestHandler({
    endpoint: "/api/trpc",
    req: request,
    router: appRouter,
    createContext,
    onError:
      process.env.NODE_ENV === "development"
        ? ({ path, error }) => {
            console.error(`[tRPC failed on ${path ?? "<no-path>"}]`, error.message);
          }
        : undefined,
  });

  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const GET = handler;
export const POST = handler;
