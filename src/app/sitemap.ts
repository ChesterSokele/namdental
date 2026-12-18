import type { MetadataRoute } from "next";
import { siteUrl } from "@/content/clinic";
import { services } from "@/content/services";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/about", "/services", "/team", "/faq", "/contact", "/book", "/privacy"];
  return [
    ...pages.map((p) => ({ url: `${siteUrl}${p}` })),
    ...services.map((s) => ({ url: `${siteUrl}/services/${s.slug}` })),
  ];
}
