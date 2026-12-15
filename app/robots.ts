import type { MetadataRoute } from "next";
import { PRIVATE_PATHS, siteOrigin } from "../lib/discovery";

// Dla robotów: strona powitalna, rolka i logowanie są otwarte; reszta (strony po zalogowaniu, /admin, /api) wykluczona.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
    sitemap: `${siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)}/sitemap.xml`,
  };
}
