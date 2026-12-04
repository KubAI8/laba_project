"use client";

import type { Cost } from "../lib/cost-format";
import { CostLine, addDailyCost } from "./cost";
import { useRef, useState, type FormEvent } from "react";
import { CARD_IDS, CARD_META, missingCard, type CardId, type TravelCard } from "../lib/travel-cards";

type Place = { miasto: string; kraj: string; data: string };
type Loaded = { place: Place; cards: TravelCard[] };
// Stan karty wynika z danych: brak karty = „Ładuję…”, karta z polem "blad" = „Brak danych”, reszta = „OK”.
type CardStatus = "loading" | "ok" | "missing";
const statusOf = (card: TravelCard | undefined): CardStatus => (!card ? "loading" : "blad" in card ? "missing" : "ok");
type Answer<T> = { status: "loading" } | { status: "ok"; value: T } | { status: "error"; text: string };
type Comparison = {
  rekomendacja: { indeks: 0 | 1; miasto: string; uzasadnienie: string } | null;
  uwagi: string[];
};

const ICONS: Record<CardId, string> = { pogoda: "≋", waluty: "⇄", swieta: "✦", wikipedia: "§", czas: "◷" };
const STATUS_LABEL: Record<CardStatus, string> = { loading: "Ładuję…", ok: "OK", missing: "Brak danych" };

// „RRRR-MM-DD GG:MM” czasu polskiego — jak `pobrano` z serwera (fetchedAt), bez ciągnięcia kodu serwera do przeglądarki.
const now = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Warsaw" }).slice(0, 16);

// Do modelu wysyłamy z karty tylko to, czego potrzebuje.
const cardForModel = (card: TravelCard) =>
  "blad" in card
    ? { tytul: card.tytul, zrodlo: card.zrodlo, blad: card.blad }
    : { tytul: card.tytul, zrodlo: card.zrodlo, wartosc: card.wartosc, szczegoly: card.szczegoly };
const cityForModel = ({ place, cards }: Loaded) => ({ miasto: place.miasto, kraj: place.kraj, karty: cards.map(cardForModel) });

// „2026-11-17 11:43” → „11:43” — data jest w nagłówku, na karcie wystarczy godzina.
const hourOf = (fetched: string) => fetched.split(" ")[1] ?? fetched;

const sameCity = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Koszt (gdy endpoint go zwraca) od razu trafia do sumy za dziś.
async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  addDailyCost(data?.cost);
  return { response, data };
}

// Pobieranie kart jednego miasta: strumień z /api/travel, każda karta trafia do stanu, gdy tylko dotrze.
// Tryb „Porównaj” używa dwóch niezależnych kopii tego haka.
function useCityCards() {
  const [place, setPlace] = useState<Place | null>(null);
  const [cards, setCards] = useState<Partial<Record<CardId, TravelCard>>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Numer zapytania: odpowiedź na starsze kliknięcie nie nadpisze nowszych danych.
  const requestRef = useRef(0);

  // Zwraca komplet kart albo null (błąd, nieznane miasto albo zapytanie już nieaktualne).
  async function load(target: { city: string; date: string }): Promise<Loaded | null> {
    const id = ++requestRef.current;
    const isCurrent = () => id === requestRef.current;
    setLoading(true);
    setError(null);
    setCards({});
    // Kopia stanu poza Reactem — po „done” od razu wiemy, co zwrócić.
    const received = new Map<CardId, TravelCard>();
    let current: Place | null = null;
    try {
      const response = await fetch("/api/travel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => null);
        if (!isCurrent()) return null;
        setPlace(null);
        setError(data?.message ?? `Nie udało się pobrać danych (${response.status}).`);
        return null;
      }

      // Strumień NDJSON: każda linia to osobny JSON — miejsce, karta albo „done”.
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const message = JSON.parse(line);
          if (!isCurrent()) return null;
          if (message.type === "place") {
            current = { miasto: message.miasto, kraj: message.kraj, data: message.data };
            setPlace(current);
          } else if (message.type === "card") {
            const card = message.card as TravelCard;
            received.set(card.id, card);
            setCards((prev) => ({ ...prev, [card.id]: card }));
          }
        }
      }
    } catch {
      if (isCurrent() && !current) setError("Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
    if (!isCurrent() || !current) return null;

    // Karty, które nie dotarły (np. zerwane połączenie), też kończą jako „Brak danych” — nie wiszą w „Ładuję…”.
    const all = CARD_IDS.map(
      (cardId) => received.get(cardId) ?? missingCard(cardId, "Połączenie przerwane przed pobraniem tej karty.", now()),
    );
    setCards(Object.fromEntries(all.map((card) => [card.id, card])));
    return { place: current, cards: all };
  }

  // Czyści wszystko i unieważnia trwające zapytanie (zmiana trybu).
  function reset() {
    requestRef.current++;
    setPlace(null);
    setCards({});
    setError(null);
    setLoading(false);
  }

  return { place, cards, error, loading, load, reset };
}

function CardView({ cardId, card, label }: { cardId: CardId; card: TravelCard | undefined; label?: string }) {
  const status = statusOf(card);
  return (
    <section className="panel travel-card" aria-busy={status === "loading"}>
      <div className="travel-card-head">
        <h3 className="travel-card-title">
          {ICONS[cardId]} {CARD_META[cardId].tytul}
          {/* W porównaniu karty mogą stać jedna pod drugą (wąski ekran) — nazwa miasta zawsze przy karcie. */}
          {label && <span className="travel-card-city"> · {label}</span>}
        </h3>
        <span className={`travel-badge travel-badge-${status}`}>{STATUS_LABEL[status]}</span>
      </div>
      {!card && <p className="status travel-detail">Pobieram z: {CARD_META[cardId].zrodlo}…</p>}
      {card && "blad" in card && (
        <>
          <p className="warn travel-card-error">Brak danych — spróbuj odświeżyć.</p>
          <p className="msg-meta travel-detail">Powód: {card.blad}</p>
        </>
      )}
      {card && !("blad" in card) && (
        <>
          <div className="travel-value">{card.wartosc}</div>
          {card.szczegoly.map((line) => (
            <p key={line} className="travel-detail">{line}</p>
          ))}
          {card.link && (
            <a href={card.link} target="_blank" rel="noopener noreferrer" className="travel-detail">
              Czytaj w Wikipedii ↗
            </a>
          )}
        </>
      )}
      {card && (
        <div className="msg-meta travel-meta">
          {card.zrodlo} · pobrano {hourOf(card.pobrano)}
        </div>
      )}
    </section>
  );
}

// Sam asystent (formularz, karty, podsumowanie) — używany w zakładce „Podróż” czatu i na stronie /dashboard.
export default function TravelAssistant({ defaultDate }: { defaultDate: string }) {
  const [mode, setMode] = useState<"single" | "compare">("single");
  const [city, setCity] = useState("");
  const [cityB, setCityB] = useState("");
  const [date, setDate] = useState(defaultDate);
  const first = useCityCards();
  const second = useCityCards();
  const [summary, setSummary] = useState<Answer<string> | null>(null);
  const [comparison, setComparison] = useState<Answer<Comparison> | null>(null);
  // Numer całego sprawdzenia (karty + podsumowanie lub rekomendacja) — spóźniona odpowiedź nic nie nadpisze.
  const runRef = useRef(0);
  const [cost, setCost] = useState<Cost | null>(null);

  const compare = mode === "compare";
  const loading = first.loading || second.loading;
  const duplicate = compare && city.trim() !== "" && cityB.trim() !== "" && sameCity(city, cityB);
  const canSubmit = compare ? city.trim().length >= 2 && cityB.trim().length >= 2 && !duplicate : city.trim().length >= 2;

  async function run(firstCity: string, secondCity: string | null, day: string) {
    const id = ++runRef.current;
    setSummary(null);
    setComparison(null);
    setCost(null);
    if (secondCity === null) {
      const result = await first.load({ city: firstCity, date: day });
      if (result && id === runRef.current) void loadSummary(result, id);
      return;
    }
    const [a, b] = await Promise.all([first.load({ city: firstCity, date: day }), second.load({ city: secondCity, date: day })]);
    if (id !== runRef.current) return;
    if (a && b) void loadComparison(a, b, day, id);
    else setComparison({ status: "error", text: "Nie mogę porównać: dla jednego z miast nie ma danych (powód nad kartami)." });
  }

  // Podsumowanie po wszystkich kartach: model widzi, których źródeł zabrakło.
  async function loadSummary(loaded: Loaded, id: number) {
    setSummary({ status: "loading" });
    try {
      const { response, data } = await postJson("/api/travel/summary", { ...cityForModel(loaded), data: loaded.place.data });
      if (id !== runRef.current) return;
      setCost(data?.cost ?? null);
      setSummary(
        response.ok && data?.ok
          ? { status: "ok", value: data.summary }
          : { status: "error", text: data?.message ?? "Agent nie przygotował podsumowania." },
      );
    } catch {
      if (id === runRef.current) setSummary({ status: "error", text: "Brak połączenia — podsumowanie niedostępne." });
    }
  }

  async function loadComparison(a: Loaded, b: Loaded, day: string, id: number) {
    setComparison({ status: "loading" });
    try {
      const { response, data } = await postJson("/api/travel/compare", { data: day, miasta: [cityForModel(a), cityForModel(b)] });
      if (id !== runRef.current) return;
      setCost(data?.cost ?? null);
      setComparison(
        response.ok && data?.ok
          ? { status: "ok", value: { rekomendacja: data.rekomendacja, uwagi: data.uwagi } }
          : { status: "error", text: data?.message ?? "Agent nie przygotował rekomendacji." },
      );
    } catch {
      if (id === runRef.current) setComparison({ status: "error", text: "Brak połączenia — rekomendacja niedostępna." });
    }
  }

  function switchMode(next: "single" | "compare") {
    if (next === mode) return;
    runRef.current++;
    first.reset();
    second.reset();
    setSummary(null);
    setComparison(null);
    setCost(null);
    setMode(next);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (canSubmit) void run(city.trim(), compare ? cityB.trim() : null, date);
  }

  const recommended = comparison?.status === "ok" ? comparison.value.rekomendacja : null;

  return (
    <>
      <div className="travel-modes" role="group" aria-label="Tryb asystenta">
        <button type="button" className="btn btn-ghost btn-small" disabled={!compare} onClick={() => switchMode("single")}>
          Jedno miasto
        </button>
        <button type="button" className="btn btn-ghost btn-small" disabled={compare} onClick={() => switchMode("compare")}>
          Porównaj
        </button>
      </div>

      <form onSubmit={handleSubmit} className="panel travel-form">
        <label className="travel-field">
          <span className="subtle">{compare ? "Pierwsze miasto" : "Dokąd jedziesz?"}</span>
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="np. Lizbona" className="input" maxLength={80} required minLength={2} />
        </label>
        {compare && (
          <label className="travel-field">
            <span className="subtle">Drugie miasto</span>
            <input value={cityB} onChange={(e) => setCityB(e.target.value)} placeholder="np. Barcelona" className="input" maxLength={80} required minLength={2} />
          </label>
        )}
        <label className="travel-field travel-field-date">
          <span className="subtle">Kiedy?</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" required />
        </label>
        <div className="travel-actions">
          <button type="submit" className="btn" disabled={loading || !canSubmit}>
            {loading ? "Sprawdzam…" : compare ? "Porównaj" : "Sprawdź"}
          </button>
          {first.place && (!compare || second.place) && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={loading}
              onClick={() => void run(first.place!.miasto, compare ? second.place!.miasto : null, first.place!.data)}
              title="Pobierz dane ponownie"
            >
              ↻ Odśwież
            </button>
          )}
        </div>
      </form>
      {cost && <CostLine cost={cost} />}
      {duplicate && <p className="warn" role="alert">Podaj dwa różne miasta.</p>}

      {!compare && (
        <>
          {first.error && <p className="error" role="alert">{first.error}</p>}
          {first.place && (
            <>
              <h2 className="travel-heading">
                {first.place.miasto}, {first.place.kraj} · {first.place.data}
              </h2>
              <div className="travel-grid">
                {CARD_IDS.map((cardId) => (
                  <CardView key={cardId} cardId={cardId} card={first.cards[cardId]} />
                ))}
              </div>
              {summary && (
                <section className="panel travel-summary" aria-live="polite">
                  <h3 className="travel-card-title">◈ Podsumowanie od agenta</h3>
                  {summary.status === "loading" ? (
                    <p className="status">Agent czyta karty i pakuje walizkę…</p>
                  ) : (
                    <p className={summary.status === "error" ? "warn" : undefined} style={{ margin: 0 }}>
                      {summary.status === "ok" ? summary.value : summary.text}
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}

      {compare && (first.place || second.place || first.error || second.error) && (
        <>
          <div className="compare-grid">
            {[first, second].map((side, i) => (
              <div key={i} className="compare-head">
                {side.place ? (
                  <h2 className="travel-heading">
                    {side.place.miasto}, {side.place.kraj}
                    {recommended?.indeks === i && <span className="travel-badge travel-badge-ok compare-pick">✦ Polecane</span>}
                  </h2>
                ) : side.error ? (
                  <p className="error" role="alert">{side.error}</p>
                ) : (
                  <p className="status">Sprawdzam…</p>
                )}
              </div>
            ))}
            {CARD_IDS.flatMap((cardId) =>
              [first, second].map((side, i) =>
                side.place ? (
                  <CardView key={`${cardId}-${i}`} cardId={cardId} card={side.cards[cardId]} label={side.place.miasto} />
                ) : (
                  <div key={`${cardId}-${i}`} />
                ),
              ),
            )}
          </div>
          {first.place && <p className="subtle">Termin dla obu miast: {first.place.data}</p>}

          {comparison && (
            <section className="panel travel-summary" aria-live="polite">
              <h3 className="travel-card-title">◈ Rekomendacja agenta</h3>
              {comparison.status === "loading" && <p className="status">Agent porównuje karty obu miast…</p>}
              {comparison.status === "error" && <p className="warn" style={{ margin: 0 }}>{comparison.text}</p>}
              {comparison.status === "ok" && (
                <>
                  {comparison.value.rekomendacja && (
                    <p style={{ margin: "0 0 6px" }}>
                      <strong>Polecam: {comparison.value.rekomendacja.miasto}.</strong> {comparison.value.rekomendacja.uzasadnienie}
                    </p>
                  )}
                  {comparison.value.uwagi.map((note) => (
                    <p key={note} className="warn travel-detail">{note}</p>
                  ))}
                </>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
