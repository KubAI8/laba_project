// Odczyt i zapis ustawień wyglądu (motyw, ruch) w przeglądarce — jedno miejsce dla przełączników w menu ⚙ i dla palety poleceń.
// Atrybut na <html> działa od razu, wybór trafia też do localStorage (z try/catch: tryb prywatny itp.).
import { DEFAULT_THEME, THEME_KEY, parseTheme, type ThemeChoice } from "../lib/theme";
import { DEFAULT_MOTION, MOTION_KEY, parseMotion, type MotionChoice } from "../lib/motion";

export function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

// „Auto” zapisuje się jawnie jako „system” (strona słucha systemu), bo brak wpisu znaczy „nikt nie wybrał”, czyli ciemny (domyślny).
export function applyTheme(choice: ThemeChoice): void {
  if (choice === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", choice);
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // brak dostępu do localStorage — motyw działa do odświeżenia strony
  }
}

export function readMotion(): MotionChoice {
  try {
    return parseMotion(localStorage.getItem(MOTION_KEY));
  } catch {
    return DEFAULT_MOTION;
  }
}

export function applyMotion(choice: MotionChoice): void {
  if (choice === "off") document.documentElement.setAttribute("data-motion", "off");
  else document.documentElement.removeAttribute("data-motion");
  try {
    localStorage.setItem(MOTION_KEY, choice);
  } catch {
    // brak dostępu do localStorage — wybór działa do odświeżenia strony
  }
}
