// „Odprawa załogi”: pierwsze wejście nowej osoby. Agent wita się jednym zdaniem o tym, w czym pomaga, i zadaje dwa pytania o swój
// głos (jak ma brzmieć i jak mocno odlatywać w żartach). Odpowiedzi trafiają do profilu TEJ osoby (/api/profile, klient użytkownika),
// więc przy następnych wejściach agent już nie pyta: pytania znikają, gdy profil ma obie odpowiedzi. Czysta logika, bez przeglądarki.
import { missingCorePreferences, type Preferences, type Profile } from "./profile.ts";

export type OnboardingKey = "persona_agenta" | "poziom_absurdu";
// Kolejność pytań. Klucze to dwie z trzech preferencji rdzeniowych (CORE_PREFERENCES): agent stosuje je od razu w odpowiedziach.
export const ONBOARDING_KEYS: OnboardingKey[] = ["persona_agenta", "poziom_absurdu"];

// Pytania, na które profil jeszcze nie ma odpowiedzi; null = odprawa zbędna (komplet, albo profil niedostępny: i tak nie dałoby się zapisać).
export function onboardingFor(profile: Profile): OnboardingKey[] | null {
  if (profile.unavailable) return null;
  const missing = new Set(missingCorePreferences(profile.preferences).map((core) => core.key));
  const steps = ONBOARDING_KEYS.filter((key) => missing.has(key));
  return steps.length > 0 ? steps : null;
}

// Jedno zdanie o tym, w czym agent pomaga, plus zapowiedź dwóch pytań. Powstaje w aplikacji (nie w modelu): jest natychmiast i nic nie kosztuje.
export function onboardingGreeting(name: string | null): string {
  const hello = name ? `Cześć, ${name}.` : "Cześć.";
  return `${hello} Jestem Plan Tygodnia: z listy zadań układam plan z trzema najważniejszymi na każdy wolny wieczór i zapamiętuję godziny pracy oraz stałe terminy. Dwa szybkie pytania i ustawiam się pod Ciebie.`;
}

export type PersonaOption = { value: string; sigil: string; sample: string };
export const PERSONA_OPTIONS: PersonaOption[] = [
  { value: "rzeczowy doradca", sigil: "◍", sample: "Dobrze, ułożę to. Najpierw to, co ma termin w tym tygodniu." },
  { value: "spokojny trener", sigil: "✦", sample: "Trzy zadania na wieczór wystarczą. Reszta poczeka do przyszłego tygodnia." },
  { value: "kapitan statku kosmicznego", sigil: "▲", sample: "Kapitan melduje: kurs na tydzień ustalony, trzy zadania na każdą wachtę." },
  { value: "zwięzły kolega", sigil: "☽", sample: "Wtorek: trzy rzeczy. Czwartek: trzy rzeczy. Reszta za tydzień." },
];

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 5;
export const LEVEL_LABELS: Record<number, string> = { 1: "ledwo żart", 2: "lekko", 3: "w sam raz", 4: "mocno", 5: "pełny odlot" };
// Końcówka próbki rośnie z poziomem absurdu: przy 1–2 nic, potem coraz więcej kosmosu.
const LEVEL_TAILS: Record<number, string> = {
  1: "",
  2: "",
  3: " (mrugam porozumiewawczo)",
  4: " …a kawa stygnie gdzieś na orbicie.",
  5: " …a zadania, które się nie zmieściły, odlatują na orbitę do przyszłego tygodnia.",
};

// Wartości, które zapisuje „Pomiń”: neutralne i widoczne w profilu (można je zmienić na stronie /profile), żeby agent nie pytał w kółko.
export const SKIP_DEFAULTS: { persona_agenta: string; poziom_absurdu: number } = { persona_agenta: "rzeczowy doradca", poziom_absurdu: 2 };

// Próbka głosu zaraz po kliknięciu: użytkownik od razu „słyszy”, jak będzie brzmiał agent. Własna persona nie ma gotowej próbki, ale fakty
// zawsze podaje dokładnie (tak mówi instrukcja agenta); bez wyboru persony próbka jest po prostu neutralna.
export function voiceSample(persona: string | null, level: number | null): string {
  const tail = level !== null ? (LEVEL_TAILS[level] ?? "") : "";
  const preset = PERSONA_OPTIONS.find((option) => option.value === persona);
  if (preset) return `${preset.sample}${tail}`;
  if (persona) return `Brzmię jak „${persona}”, ale dni, terminy i liczby zawsze podam dokładnie.${tail}`;
  return `Pierwszy lot próbny z domyślnym głosem.${tail}`;
}

// Odpowiedzi z profilu do próbki (np. po wejściu, gdy jedno pytanie już zostało zadane wcześniej).
export function answersFrom(preferences: Preferences): { persona: string | null; level: number | null } {
  const persona = preferences.persona_agenta;
  const level = preferences.poziom_absurdu;
  return { persona: typeof persona === "string" ? persona : null, level: typeof level === "number" ? level : null };
}
