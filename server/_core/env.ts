const fallbackAppUrl =
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000";

export const ENV = {
  appId: "local",
  jwtSecret: (process.env.JWT_SECRET ?? "").trim(),
  bootstrapAdminToken: (process.env.BOOTSTRAP_ADMIN_TOKEN ?? "").trim(),
  cronSecret: (process.env.CRON_SECRET ?? "").trim(),
  jobRunnerSecret: (process.env.JOB_RUNNER_SECRET ?? "").trim(),
  databaseUrl: process.env.DATABASE_URL ?? "",
  postgresUrl: process.env.POSTGRES_URL ?? "",
  isProduction: process.env.NODE_ENV === "production",
  allowMemoryDb: process.env.NODE_ENV !== "production" && process.env.ALLOW_MEMORY_DB === "true",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  brevoApiKey: process.env.BREVO_API_KEY ?? "",
  publicAppUrl: (process.env.PUBLIC_APP_URL || process.env.NEXT_PUBLIC_APP_URL || fallbackAppUrl).replace(/\/+$/, ""),
};
