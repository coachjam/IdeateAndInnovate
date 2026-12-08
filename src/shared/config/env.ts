import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PUBLIC_APP_URL: z.string().trim().optional().default(""),
  NEXT_PUBLIC_APP_URL: z.string().trim().optional().default(""),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().trim().optional().default(""),
  VERCEL_URL: z.string().trim().optional().default(""),
  DATABASE_URL: z.string().trim().optional().default(""),
  POSTGRES_URL: z.string().trim().optional().default(""),
  ALLOW_MEMORY_DB: z.string().trim().optional().default(""),
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().optional().default(""),
  SUPABASE_URL: z.string().trim().optional().default(""),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().optional().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional().default(""),
  JWT_SECRET: z.string().trim().optional().default(""),
  BOOTSTRAP_ADMIN_TOKEN: z.string().trim().optional().default(""),
  CRON_SECRET: z.string().trim().optional().default(""),
  JOB_RUNNER_SECRET: z.string().trim().optional().default(""),
  BREVO_API_KEY: z.string().trim().optional().default(""),
  BREVO_SENDER_EMAIL: z.string().trim().optional().default(""),
  BREVO_SENDER_NAME: z.string().trim().optional().default("IDEATE & INNOVATE"),
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(""),
  CLOUDINARY_API_KEY: z.string().trim().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().trim().optional().default(""),
  AURELITH_WEBSITE_URL: z.string().trim().optional().default(""),
  AURELIAN_COMMUNITY_URL: z.string().trim().optional().default(""),
});

export type CanonicalEnv = {
  nodeEnv: "development" | "test" | "production";
  isProduction: boolean;
  publicAppUrl: string;
  databaseUrl: string;
  allowMemoryDb: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  jwtSecret: string;
  bootstrapAdminToken: string;
  cronSecret: string;
  jobRunnerSecret: string;
  brevoApiKey: string;
  brevoSenderEmail: string;
  brevoSenderName: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  aurelithWebsiteUrl: string;
  aurelianCommunityUrl: string;
};

export function normalizeOriginUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolvePublicAppUrl(envSource: Record<string, string | undefined> = process.env): string {
  const candidates = [
    envSource.PUBLIC_APP_URL ?? "",
    envSource.NEXT_PUBLIC_APP_URL ?? "",
    envSource.VERCEL_PROJECT_PRODUCTION_URL ? `https://${envSource.VERCEL_PROJECT_PRODUCTION_URL}` : "",
    envSource.VERCEL_URL ? `https://${envSource.VERCEL_URL}` : "",
    "http://localhost:3000",
  ];

  for (const candidate of candidates) {
    const normalized = normalizeOriginUrl(candidate);
    if (normalized) return normalized;
  }
  return "http://localhost:3000";
}

export function getCanonicalEnv(envSource: Record<string, string | undefined> = process.env): CanonicalEnv {
  const parsed = serverEnvSchema.parse(envSource);
  const isProduction = parsed.NODE_ENV === "production";
  const databaseUrl = parsed.DATABASE_URL || parsed.POSTGRES_URL;
  const allowMemoryDb = !isProduction && parsed.ALLOW_MEMORY_DB === "true";

  if (isProduction && !databaseUrl) {
    throw new Error("[config] DATABASE_URL or POSTGRES_URL must be configured in production.");
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    isProduction,
    publicAppUrl: resolvePublicAppUrl(envSource),
    databaseUrl,
    allowMemoryDb,
    supabaseUrl: parsed.NEXT_PUBLIC_SUPABASE_URL || parsed.SUPABASE_URL,
    supabaseAnonKey: parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: parsed.SUPABASE_SERVICE_ROLE_KEY,
    jwtSecret: parsed.JWT_SECRET,
    bootstrapAdminToken: parsed.BOOTSTRAP_ADMIN_TOKEN,
    cronSecret: parsed.CRON_SECRET,
    jobRunnerSecret: parsed.JOB_RUNNER_SECRET,
    brevoApiKey: parsed.BREVO_API_KEY,
    brevoSenderEmail: parsed.BREVO_SENDER_EMAIL,
    brevoSenderName: parsed.BREVO_SENDER_NAME || "IDEATE & INNOVATE",
    cloudinaryCloudName: parsed.CLOUDINARY_CLOUD_NAME,
    cloudinaryApiKey: parsed.CLOUDINARY_API_KEY,
    cloudinaryApiSecret: parsed.CLOUDINARY_API_SECRET,
    aurelithWebsiteUrl: parsed.AURELITH_WEBSITE_URL,
    aurelianCommunityUrl: parsed.AURELIAN_COMMUNITY_URL,
  };
}

/**
 * Builds an absolute canonical URL from PUBLIC_APP_URL / NEXT_PUBLIC_APP_URL.
 */
export function buildAppUrl(
  path = "/",
  envSource: Record<string, string | undefined> = process.env,
): string {
  const origin = resolvePublicAppUrl(envSource);
  const safePath = path.startsWith("/") ? path : `/${path}`;
  return new URL(safePath, `${origin}/`).toString();
}
