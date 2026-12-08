import postgres, { type Sql } from "postgres";

const globalForPg = globalThis as typeof globalThis & {
  __iiPgClient?: Sql;
  __iiPgUrl?: string;
};

function resolveSslOption(connectionString: string): "require" | false {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    if (sslMode === "disable") return false;
    if (
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      sslMode !== "require"
    ) {
      return false;
    }
  } catch {
    // Fallback to require for non-standard URLs
  }
  return "require";
}

/**
 * Returns a single shared `postgres` connection pool across both the canonical
 * `ii`-schema Drizzle instance (`src/shared/db/index.ts`) and the legacy
 * `public`-schema Drizzle instance (`server/db.ts`).
 *
 * `prepare: false` is enabled for compatibility with Supabase Supavisor
 * transaction-mode pooler (port 6543).
 */
export function getSharedPostgresClient(connectionString: string): Sql {
  if (globalForPg.__iiPgClient && globalForPg.__iiPgUrl === connectionString) {
    return globalForPg.__iiPgClient;
  }

  const client = postgres(connectionString, {
    prepare: false,
    ssl: resolveSslOption(connectionString),
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });

  globalForPg.__iiPgClient = client;
  globalForPg.__iiPgUrl = connectionString;
  return client;
}
