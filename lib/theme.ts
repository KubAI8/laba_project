// Motyw strony: „system” (domyślnie, bez wpisu w localStorage), „light” albo „dark”.
// Wybór trafia do atrybutu data-theme na <html>; kolory dla każdego wariantu są w app/globals.css.
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "studio-nova-theme";

export const THEME_ORDER: ThemeChoice[] = ["system", "light", "dark"];

export function nextTheme(current: ThemeChoice): ThemeChoice {
  return THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
}

export function parseTheme(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

// Skrypt w <head>: ustawia data-theme, zanim przeglądarka cokolwiek namaluje — bez mignięcia złego motywu.
// try/catch: localStorage bywa zablokowany (tryb prywatny, wyłączone ciasteczka) — wtedy zostaje „system”.
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
