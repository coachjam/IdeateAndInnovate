import type { MetadataRoute } from "next";
import { ENV } from "@server/_core/env";

export default function robots(): MetadataRoute.Robots {
  const origin = ENV.publicAppUrl;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/auth", "/register", "/api/"],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
