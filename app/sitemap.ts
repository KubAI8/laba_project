import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, siteOrigin } from "../lib/discovery";

// Mapa strony: tylko strony publiczne (bez logowania).
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  return PUBLIC_PAGES.map((page) => ({ url: `${origin}${page.path}` }));
}
