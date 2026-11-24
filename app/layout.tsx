import type { ReactNode } from "react";
import "./globals.css";
import { THEME_SCRIPT } from "../lib/theme";
import AuthWatcher from "./auth-watcher";
import InlineScript from "./inline-script";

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
        <AuthWatcher />
        {children}
      </body>
    </html>
  );
}
