import { FEATURES, META, PRODUCT_NAME } from "./landing.ts";
import { siteUrl } from "./site.ts";

// Paczka dla robotów i agentów AI: robots.txt, sitemap.xml, llms.txt i manifest ARD (/.well-known/ard.json). Wszystko to publiczny
// opis strony powitalnej (te same teksty co w lib/landing.ts), bez danych użytkowników. Strony po zalogowaniu i /admin są wykluczone.

// Adres główny, gdy NEXT_PUBLIC_SITE_URL nie jest ustawiona (np. lokalnie). Na Vercelu zmienna jest ustawiona na agentnova.pl.
export const DEFAULT_SITE = "https://agentnova.pl";
export const siteOrigin = (value: string | undefined): string => siteUrl(value)?.origin ?? DEFAULT_SITE;

// Strony publiczne (bez logowania): widoczne w mapie strony i w llms.txt.
export const PUBLIC_PAGES = [
  { path: "/", title: "Strona powitalna", text: "Co robi agent, dla kogo jest i jak zacząć." },
  { path: "/rolka", title: "Rolka o agencie", text: "Piętnaście sekund o agencie: problem, trzy funkcje i adres." },
  { path: "/login", title: "Logowanie i rejestracja", text: "Konto zakładasz e-mailem albo przez Google." },
] as const;

// Strony tylko dla zalogowanych i punkty końcowe aplikacji: roboty nie mają tam czego szukać (i tak przekierowuje je /login albo zwraca 401).
export const PRIVATE_PATHS = ["/admin", "/api", "/auth", "/briefings", "/dashboard", "/email-triage", "/history", "/misje", "/profile", "/upload"] as const;

export function llmsTxt(origin: string): string {
  const pages = PUBLIC_PAGES.map((page) => `- [${page.title}](${origin}${page.path}): ${page.text}`).join("\n");
  const features = FEATURES.map((feature) => `- **${feature.title}.** ${feature.text}`).join("\n");
  return `# ${PRODUCT_NAME}

> ${META.description}

${PRODUCT_NAME} to asystent obsługi klienta dla małej firmy usługowej. Odpowiada wyłącznie na podstawie bazy wiedzy firmy (cennik, regulamin, promocje) i niczego nie wysyła w imieniu firmy: szkic sprawdza pracownik.

## Co robi agent

${features}

## Strony publiczne

${pages}

## Dla robotów

- [Mapa strony](${origin}/sitemap.xml): lista stron publicznych.
- [Manifest ARD](${origin}/.well-known/ard.json): opis agenta dla rejestrów agentów.

## Uwaga

Reszta aplikacji (rozmowy, historia, panel) wymaga zalogowania i nie jest publiczna.
`;
}

export function ardManifest(origin: string) {
  const host = new URL(origin).hostname;
  return {
    entries: [
      {
        identifier: `urn:air:${host}:agent`,
        displayName: PRODUCT_NAME,
        type: "text/html",
        url: `${origin}/`,
        description: META.description,
        capabilities: FEATURES.map((feature) => feature.title),
        representativeQueries: [
          "agent, który pisze szkice odpowiedzi dla klientów na podstawie cennika i regulaminu",
          "jak policzyć wycenę z VAT dla klienta małej firmy",
          "posortować maile od klientów według kategorii i priorytetu",
        ],
        tags: ["obsługa klienta", "szkice odpowiedzi", "baza wiedzy", "wyceny"],
      },
    ],
  };
}
