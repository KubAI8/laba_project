import type { MetadataRoute } from "next";
import { META, PRODUCT_NAME } from "../lib/landing";
import { BRAND } from "../lib/site";

// Opis aplikacji dla przeglądarki i telefonu („Dodaj do ekranu głównego”). To tylko opis — bez trybu offline i bez service workera.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${PRODUCT_NAME}: szkice odpowiedzi dla klientów`,
    short_name: PRODUCT_NAME,
    description: META.description,
    lang: "pl",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.bg,
    theme_color: BRAND.bg,
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png" },
    ],
  };
}
