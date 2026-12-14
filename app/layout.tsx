import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
// Wizja „NEXUS 2100”: warstwa stylów NAD wersją B (globals.css), ładowana po niej. Czystą wersję B daje gałąź ui-wersja-b — sam brak
// tego importu zostawiłby znaczniki i zachowania wizji (sigile, karty, sekwencja startu, styl obrazów, nowa rozmowa po logowaniu) bez stylów.
import "./nexus.css";
import { THEME_SCRIPT } from "../lib/theme";
import { BOOT_SCRIPT } from "../lib/boot";
import { MOTION_SCRIPT } from "../lib/motion";
import AuthWatcher from "./auth-watcher";
import InlineScript from "./inline-script";
import CoreOrb from "./core-orb";
import NeuralField from "./neural-field";
import { AdminProvider } from "./admin-context";
import { getUser } from "../lib/auth/user";
import { isAdminEmail } from "../lib/admin-emails";
import { META, PRODUCT_NAME } from "../lib/landing";
import { BRAND, siteUrl } from "../lib/site";

// Kroje NEXUS 2100: Space Grotesk (geometryczny, „techniczny” tekst) i JetBrains Mono (znaczniki systemu). next/font pobiera je przy
// budowaniu i serwuje z naszej domeny, więc przeglądarka nie łączy się z Google; latin-ext = polskie znaki.
const sans = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-nexus", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-nexus-mono", display: "swap" });

// Adres bazowy (metadataBase) ze zmiennej NEXT_PUBLIC_SITE_URL: dzięki niemu adresy obrazu podglądu i ikon są pełne (https://…).
// Bez niej Next użyje adresu wdrożenia (Vercel) albo localhost. Podgląd linku: app/opengraph-image.tsx, ikony: app/icon.tsx, manifest: app/manifest.ts.
export const metadata: Metadata = {
  metadataBase: siteUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? undefined,
  title: PRODUCT_NAME,
  description: META.description,
  applicationName: PRODUCT_NAME,
  openGraph: { type: "website", siteName: PRODUCT_NAME, locale: "pl_PL", title: META.title, description: META.description },
  twitter: { card: "summary_large_image", title: META.title, description: META.description },
};

// Kolor paska przeglądarki w telefonie: ciemne tło (jak w manifeście) przy ciemnym trybie systemu, jasne tło strony przy jasnym.
// Przełącznik motywu w aplikacji tego nie zmienia (przeglądarka czyta tylko tryb systemu).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND.lightBg },
    { media: "(prefers-color-scheme: dark)", color: BRAND.bg },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const isAdmin = isAdminEmail((await getUser())?.email);
  return (
    // suppressHydrationWarning: skrypt motywu dopisuje data-theme do <html> przed hydracją React.
    <html lang="pl" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
        <InlineScript html={MOTION_SCRIPT} />
        <InlineScript html={BOOT_SCRIPT} />
      </head>
      <body>
        <CoreOrb />
        <NeuralField />
        <AuthWatcher />
        <AdminProvider isAdmin={isAdmin}>{children}</AdminProvider>
      </body>
    </html>
  );
}
