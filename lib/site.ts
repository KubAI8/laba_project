// Adres aplikacji ze zmiennej NEXT_PUBLIC_SITE_URL (Next wstawia ją przy budowaniu). Bez „https://” też działa. Brak albo śmieci = null:
// wtedy nie ustawiamy adresu bazowego i Next sam użyje adresu wdrożenia (Vercel) albo localhost.
export function siteUrl(value: string | undefined): URL | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// Kolory marki (ciemny motyw NEXUS 2100, jak w app/nexus.css): tło, cyjan, fiolet, złoto, tekst. Do ikon, obrazu podglądu i manifestu,
// gdzie nie ma zmiennych CSS. Jeśli zmieniasz paletę w nexus.css, zmień i tutaj (pilnuje tego tests/brand.test.ts).
export const BRAND = { bg: "#04050c", ion: "#5ef2ff", plasma: "#b86bff", solar: "#ffd36b", text: "#f1eef8", muted: "#a49bbd", lightBg: "#e6dff6" } as const;
