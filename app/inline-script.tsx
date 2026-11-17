"use client";

// Skrypt w <head>, który ma się wykonać tylko raz — przy ładowaniu HTML z serwera (wzór z dokumentacji Next:
// preventing-flash-before-hydration.md). W przeglądarce React i tak nie uruchamia <script> i ostrzega o tym
// w konsoli, więc po stronie klienta oznaczamy go jako zwykły tekst (text/plain).
// "use client" jest potrzebne, bo w komponencie serwerowym typeof window byłoby zawsze "undefined".
export default function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
