import type { MetadataRoute } from "next";
import { allServices, portfolio } from "@/lib/content";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://xeonnet.site").replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages = ["", "/about", "/services", "/portfolio", "/brands", "/clients", "/team", "/reviews", "/courses", "/careers", "/contact", "/verify", "/privacy", "/software", "/software/xeonnet-pos"];
  return [
    ...pages.map((p) => ({ url: `${SITE}${p}`, lastModified: now, changeFrequency: "monthly" as const, priority: p === "" ? 1 : 0.8 })),
    ...allServices.map((s) => ({ url: `${SITE}/services/${s.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...portfolio.map((p) => ({ url: `${SITE}/portfolio/${p.slug}`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.6 })),
  ];
}
