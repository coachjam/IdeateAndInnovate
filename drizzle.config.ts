import { defineConfig } from "drizzle-kit";

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL or POSTGRES_URL is required to run drizzle commands");
}

export default defineConfig({
  schema: [
    "./src/shared/db/schema/ii.ts",
    "./src/shared/db/schema/iiTablesPhase5.ts",
    "./src/shared/db/schema/iiTablesPhase6.ts",
  ],
  out: "./drizzle/ii",
  dialect: "postgresql",
  schemaFilter: ["ii"],
  dbCredentials: {
    url: connectionString,
  },
});
