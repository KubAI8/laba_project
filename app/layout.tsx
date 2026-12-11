import type { ReactNode } from "react";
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
import { PRODUCT_NAME } from "../lib/landing";

// Kroje NEXUS 2100: Space Grotesk (geometryczny, „techniczny” tekst) i JetBrains Mono (znaczniki systemu). next/font pobiera je przy
// budowaniu i serwuje z naszej domeny, więc przeglądarka nie łączy się z Google; latin-ext = polskie znaki.
const sans = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-nexus", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-nexus-mono", display: "swap" });

export const metadata = {
  title: PRODUCT_NAME,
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
