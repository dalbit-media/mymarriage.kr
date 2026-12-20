import type { MetadataRoute } from "next";
import { getSiteUrl } from "./site-config";

export default function robots():MetadataRoute.Robots {
  const siteUrl=getSiteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/online-fair/manage", "/profile", "/signup"] },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
