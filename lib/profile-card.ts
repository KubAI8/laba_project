// Karta tożsamości agenta na stronie /profile (NEXUS 2100): podsumowanie tego, co agent o Tobie wie — imię, persona, poziom absurdu,
// liczba innych faktów i kompletność profilu (imię + preferencje agenta z CORE_PREFERENCES). Liczone z prawdziwego profilu, nic nie
// jest wymyślone. Czyste funkcje — rysuje je app/profile-card.tsx.
import { CORE_PREFERENCES, missingCorePreferences, type Profile } from "./profile.ts";

export type CardStatus = "empty" | "partial" | "complete";

export type IdentityCard = {
  // Pierwsza litera imienia (wielka) albo „?”, gdy imienia nie ma.
  initial: string;
  name: string | null;
  persona: string | null;
  // Poziom absurdu 1–5 (liczba całkowita) albo null, gdy nie ustawiony w poprawnym kształcie.
  absurd: number | null;
  // Fakty spoza listy preferencji agenta.
  facts: number;
  // Wypełnienie kolejnych miejsc profilu: imię, potem preferencje agenta w kolejności z CORE_PREFERENCES.
  slots: boolean[];
  set: number;
  total: number;
  status: CardStatus;
};

export const STATUS_LABELS: Record<CardStatus, string> = { empty: "pusta", partial: "częściowa", complete: "aktywna" };

export function identityCard(profile: Pick<Profile, "name" | "preferences">): IdentityCard {
  const missing = new Set(missingCorePreferences(profile.preferences).map((preference) => preference.key));
  const slots = [Boolean(profile.name), ...CORE_PREFERENCES.map((preference) => !missing.has(preference.key))];
  const set = slots.filter(Boolean).length;

  const coreKeys = new Set(CORE_PREFERENCES.map((preference) => preference.key));
  const facts = Object.keys(profile.preferences).filter((key) => !coreKeys.has(key)).length;

  const persona = profile.preferences.persona_agenta;
  const level = profile.preferences.poziom_absurdu;
  const name = profile.name?.trim() || null;

  return {
    initial: name ? ([...name][0] ?? "?").toUpperCase() : "?",
    name,
    persona: typeof persona === "string" && persona.trim() !== "" ? persona.trim() : null,
    absurd: typeof level === "number" && Number.isFinite(level) ? Math.min(5, Math.max(1, Math.round(level))) : null,
    facts,
    slots,
    set,
    total: slots.length,
    status: set === 0 && facts === 0 ? "empty" : set === slots.length ? "complete" : "partial",
  };
}
