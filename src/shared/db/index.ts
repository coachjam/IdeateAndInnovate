import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as iiBaseSchema from "./schema/ii";
import * as iiPhase5Schema from "./schema/iiTablesPhase5";
import * as iiPhase6Schema from "./schema/iiTablesPhase6";
import * as iiPhase7Schema from "./schema/iiTablesPhase7";
import * as iiPhase8Schema from "./schema/iiTablesPhase8";
import { getSharedPostgresClient } from "./client";
import { getCanonicalEnv } from "../config/env";
import { ConfigurationError } from "../errors";

const iiSchemaTables = {
  ...iiBaseSchema,
  ...iiPhase5Schema,
  ...iiPhase6Schema,
  ...iiPhase7Schema,
  ...iiPhase8Schema,
};

export type IiDatabase = PostgresJsDatabase<typeof iiSchemaTables>;
export type IiTxOrDb =
  | IiDatabase
  | Parameters<Parameters<IiDatabase["transaction"]>[0]>[0];

let cachedDb: IiDatabase | null = null;
let cachedUrl: string | null = null;
let warnedMemoryFallback = false;

export function isMemoryDbAllowed(envSource: Record<string, string | undefined> = process.env): boolean {
  const isProduction = envSource.NODE_ENV === "production";
  if (isProduction) return false;
  return (
    envSource.ALLOW_MEMORY_DB === "true" ||
    envSource.AI_STUDIO_PREVIEW === "true" ||
    envSource.AIS_PREVIEW === "true" ||
    Boolean(envSource.HOSTNAME?.includes("run.app"))
  );
}

export async function getIiDb(): Promise<IiDatabase | null> {
  const env = getCanonicalEnv();
  if (env.databaseUrl) {
    if (cachedDb && cachedUrl === env.databaseUrl) {
      return cachedDb;
    }
    const client = getSharedPostgresClient(env.databaseUrl);
    cachedDb = drizzle(client, { schema: iiSchemaTables });
    cachedUrl = env.databaseUrl;
    return cachedDb;
  }

  if (env.isProduction) {
    throw new ConfigurationError(
      "DATABASE_URL or POSTGRES_URL must be configured in production.",
    );
  }

  if (isMemoryDbAllowed()) {
    if (!warnedMemoryFallback) {
      warnedMemoryFallback = true;
      console.warn(
        "[ii-db] No DATABASE_URL configured; using ephemeral in-memory RBAC/audit store for local development/testing.",
      );
    }
    return null;
  }

  throw new ConfigurationError(
    "No database configured. Set DATABASE_URL (or POSTGRES_URL), or set ALLOW_MEMORY_DB=true for local development.",
  );
}

export async function withTransaction<T>(
  fn: (tx: IiTxOrDb | null) => Promise<T>,
): Promise<T> {
  const db = await getIiDb();
  if (!db) {
    return fn(null);
  }
  return db.transaction(async tx => fn(tx));
}
