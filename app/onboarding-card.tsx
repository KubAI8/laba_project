"use client";

import Link from "next/link";
import { useState } from "react";
import {
  LEVEL_LABELS,
  LEVEL_MAX,
  LEVEL_MIN,
  PERSONA_OPTIONS,
  SKIP_DEFAULTS,
  onboardingGreeting,
  voiceSample,
  type OnboardingKey,
} from "../lib/onboarding";

type Answers = { persona: string | null; level: number | null };

// „Odprawa załogi”: powitanie agenta, dwa pytania i odpowiedzi jednym kliknięciem. Każda odpowiedź zapisuje się od razu w profilu TEJ osoby
// (PATCH /api/profile: serwer sprawdza sesję i pisze klientem użytkownika, bez udziału modelu), a pod pytaniem pojawia się próbka głosu agenta.
// Pokazuje się tylko, gdy profil nie ma jeszcze odpowiedzi (decyduje serwer), więc przy następnych wejściach agent już nie pyta.
export default function OnboardingCard({ steps, name, initial }: { steps: OnboardingKey[]; name: string | null; initial: Answers }) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [custom, setCustom] = useState("");
  const [skipped, setSkipped] = useState(false);

  const answered = (key: OnboardingKey) => (key === "persona_agenta" ? answers.persona !== null : answers.level !== null);
  const pending = steps.filter((key) => !answered(key));
  const current = pending[0] ?? null;
  const done = current === null;
  const position = steps.length - pending.length + 1;

  async function save(klucz: OnboardingKey, wartosc: string | number): Promise<boolean> {
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ klucz, wartosc: String(wartosc) }),
      });
      if (res.ok) return true;
      const body = await res.json().catch(() => null);
      setFailure(typeof body?.message === "string" ? body.message : "Nie udało się zapisać. Spróbuj ponownie.");
      return false;
    } catch {
      setFailure("Brak połączenia. Spróbuj ponownie.");
      return false;
    }
  }

  async function answerPersona(value: string) {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    setFailure("");
    if (await save("persona_agenta", text)) setAnswers((a) => ({ ...a, persona: text }));
    setBusy(false);
  }

  async function answerLevel(value: number) {
    if (busy) return;
    setBusy(true);
    setFailure("");
    if (await save("poziom_absurdu", value)) setAnswers((a) => ({ ...a, level: value }));
    setBusy(false);
  }

  // „Pomiń” zapisuje neutralne wartości (widoczne w profilu i do zmiany tam), żeby agent nie pytał przy każdym wejściu.
  async function skip() {
    if (busy) return;
    setBusy(true);
    setFailure("");
    let persona = answers.persona;
    let level = answers.level;
    if (persona === null && (await save("persona_agenta", SKIP_DEFAULTS.persona_agenta))) persona = SKIP_DEFAULTS.persona_agenta;
    if (level === null && (await save("poziom_absurdu", SKIP_DEFAULTS.poziom_absurdu))) level = SKIP_DEFAULTS.poziom_absurdu;
    setAnswers({ persona, level });
    setSkipped(persona !== null && level !== null);
    setBusy(false);
  }

  return (
    <div className="onboarding" role="group" aria-label="Odprawa załogi: dwa pytania na start">
      <p className="empty">{onboardingGreeting(name)}</p>
      <p className="onboarding-step">
        <span className="sigil" aria-hidden="true">
          ◎
        </span>{" "}
        Odprawa załogi · {done ? "zakończona" : `pytanie ${position} z ${steps.length}`}
      </p>

      {current === "persona_agenta" && (
        <>
          <p className="onboarding-question">W jakiej roli mam do Ciebie mówić?</p>
          <div className="onboarding-chips" role="group" aria-label="Rola agenta">
            {PERSONA_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className="btn btn-ghost btn-small"
                disabled={busy}
                onClick={() => answerPersona(option.value)}
              >
                <span className="sigil" aria-hidden="true">
                  {option.sigil}
                </span>{" "}
                {option.value}
              </button>
            ))}
          </div>
          <form
            className="onboarding-custom"
            onSubmit={(e) => {
              e.preventDefault();
              void answerPersona(custom);
            }}
          >
            <input
              className="input"
              value={custom}
              maxLength={80}
              placeholder="albo własna rola, np. pirat-księgowy"
              aria-label="Własna rola agenta"
              onChange={(e) => setCustom(e.target.value)}
            />
            <button type="submit" className="btn btn-small" disabled={busy || custom.trim() === ""}>
              Ustaw
            </button>
          </form>
        </>
      )}

      {current === "poziom_absurdu" && (
        <>
          <p className="onboarding-question">Jak mocno mam odlatywać w żartach? (1 = ledwo żart, 5 = pełny odlot)</p>
          <div className="onboarding-chips" role="group" aria-label="Poziom absurdu">
            {Array.from({ length: LEVEL_MAX - LEVEL_MIN + 1 }, (_, i) => LEVEL_MIN + i).map((level) => (
              <button key={level} type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => answerLevel(level)}>
                {level} · {LEVEL_LABELS[level]}
              </button>
            ))}
          </div>
        </>
      )}

      {(answers.persona !== null || answers.level !== null) && (
        <p className="onboarding-sample">„{voiceSample(answers.persona, answers.level)}”</p>
      )}

      {failure && (
        <p className="login-status" data-access="failed" role="status">
          <span aria-hidden="true">△ </span>
          {failure}
        </p>
      )}
      {done && !failure && (
        <p className="login-status" data-access="granted" role="status">
          <span aria-hidden="true">✓ </span>
          {skipped ? "Ustawiłem domyślnie" : "Zapisano w Twoim profilu"} ·{" "}
          <Link href="/profile" prefetch={false}>
            Profil
          </Link>
        </p>
      )}
      {!done && (
        <button type="button" className="onboarding-skip" disabled={busy} onClick={skip}>
          Pomiń (ustawię domyślnie)
        </button>
      )}
    </div>
  );
}
