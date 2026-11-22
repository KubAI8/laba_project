// Motyw strony: „dark” (domyślnie, gdy nikt nie wybrał), „light” albo „system” (Auto — jak w systemie).
// Wybór trafia do atrybutu data-theme na <html>; kolory dla każdego wariantu są w app/globals.css.
// „Auto” jest zapisywane jawnie („system”), bo brak wpisu znaczy „nikt nie wybrał”, czyli ciemny.
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "studio-nova-theme";

export const DEFAULT_THEME: ThemeChoice = "dark";

export const THEME_ORDER: ThemeChoice[] = ["system", "light", "dark"];

export function nextTheme(current: ThemeChoice): ThemeChoice {
  return THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
}

export function parseTheme(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" || value === "system" ? value : DEFAULT_THEME;
}

// Skrypt w <head>: ustawia data-theme, zanim przeglądarka cokolwiek namaluje — bez mignięcia złego motywu.
// Brak wpisu, śmieci i zablokowany localStorage (tryb prywatny, wyłączone ciasteczka) dają ciemny; „system” zostawia atrybut pusty,
// więc działa @media (prefers-color-scheme) z arkusza.
export const THEME_SCRIPT = `(function(){var t=${JSON.stringify(DEFAULT_THEME)};try{var s=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(s==="light"||s==="dark"||s==="system")t=s}catch(e){}if(t!=="system")document.documentElement.setAttribute("data-theme",t)})()`;
