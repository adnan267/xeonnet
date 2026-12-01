import type { MetadataRoute } from "next";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://xeonnet.site").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/staff", "/portal", "/learn", "/remote", "/d/", "/api/", "/login", "/set-password", "/forgot-password"] }],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
