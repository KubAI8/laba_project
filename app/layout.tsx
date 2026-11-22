import type { ReactNode } from "react";
import "./globals.css";
// Wizja „NEXUS 2100”: osobna warstwa NAD wersją B, ładowana po niej. Usunięcie tego importu przywraca wersję B.
import "./nexus.css";
import { THEME_SCRIPT } from "../lib/theme";
import InlineScript from "./inline-script";
import NeuralField from "./neural-field";

export const metadata = {
  title: "Studio Nova · Agent",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: skrypt motywu dopisuje data-theme do <html> przed hydracją React.
    <html lang="pl" suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body>
        <NeuralField />
        {children}
      </body>
    </html>
  );
}
