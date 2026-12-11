"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Wykresy dzień po dniu (Recharts działa w przeglądarce, więc to komponent kliencki). Dane liczy serwer i przekazuje tu gotowe liczby —
// ten plik nie dotyka bazy ani klucza secret. Kolory to zmienne motywu aplikacji (jasny i ciemny).
export type ChartData = {
  period: number;
  labels: string[];
  newAccounts: number[] | null;
  activeUsers: number[];
  conversations: number[] | null;
  inputTokens: number[];
  outputTokens: number[];
  costUsd: (number | null)[];
  costMissing: string[];
  costUnknownCalls: number;
};

const number = (value: unknown) => (typeof value === "number" ? value.toLocaleString("pl-PL") : "brak danych");
const usd = (value: unknown) => (typeof value === "number" ? `≈ $${value.toLocaleString("pl-PL", { maximumFractionDigits: 4 })}` : "brak danych");

const axis = { fill: "var(--muted)", fontSize: 12 };
const tooltip = {
  labelFormatter: (_: unknown, payload: readonly { payload?: { label?: string } }[]) => payload?.[0]?.payload?.label ?? "",
  contentStyle: { background: "var(--surface-strong)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" },
  labelStyle: { color: "var(--text)" },
  itemStyle: { color: "var(--text)" },
  cursor: { fill: "var(--tool-chip-bg)" },
};

function Frame({ title, note, children, empty }: { title: string; note: string; children: React.ReactNode; empty?: string }) {
  return (
    <section className="panel admin-chart">
      <h2>{title}</h2>
      <p className="profile-hint">{note}</p>
      {empty ? (
        <p className="admin-empty">{empty}</p>
      ) : (
        <div className="admin-chart-box">
          <ResponsiveContainer width="100%" height={230}>
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function Charts({ data }: { data: ChartData }) {
  const rows = data.labels.map((label, i) => ({
    label,
    short: label.replace(/^[^,]*,\s*/, ""), // na osi sama data (dd.mm), pełny opis z dniem tygodnia w dymku
    aktywni: data.activeUsers[i],
    nowe: data.newAccounts?.[i] ?? null,
    rozmowy: data.conversations?.[i] ?? null,
    wejscie: data.inputTokens[i],
    wyjscie: data.outputTokens[i],
    koszt: data.costUsd[i],
  }));
  // 7 dni: podpisana każda doba; 30 dni: co piąta, żeby daty się nie nakładały (pełny opis dnia jest w dymku).
  const xInterval = data.period > 7 ? 4 : 0;
  // Nic nie policzone (same zera i „brak danych”), a są wywołania bez ceny: zamiast pustego wykresu piszemy, czego brakuje.
  const allCostUnknown = data.costUsd.every((value) => !value);
  return (
    <div className="admin-charts">
      <Frame title="Użytkownicy" note="Aktywni (mieli wywołanie agenta) i nowe konta, dzień po dniu.">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="short" interval={xInterval} tick={axis} stroke="var(--border)" />
          <YAxis allowDecimals={false} tick={axis} stroke="var(--border)" />
          <Tooltip formatter={number} {...tooltip} />
          <Legend wrapperStyle={{ color: "var(--muted)", fontSize: 12 }} />
          <Bar dataKey="aktywni" name="Aktywni" fill="var(--ion)" radius={[4, 4, 0, 0]} />
          {data.newAccounts && <Bar dataKey="nowe" name="Nowe konta" fill="var(--solar)" radius={[4, 4, 0, 0]} />}
        </BarChart>
      </Frame>

      <Frame
        title="Rozmowy"
        note="Nowe rozmowy dzień po dniu."
        empty={data.conversations ? undefined : "Brak danych: w bazie nie ma jeszcze funkcji liczącej rozmowy (SQL z pliku baza.sql)."}
      >
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="short" interval={xInterval} tick={axis} stroke="var(--border)" />
          <YAxis allowDecimals={false} tick={axis} stroke="var(--border)" />
          <Tooltip formatter={number} {...tooltip} />
          <Bar dataKey="rozmowy" name="Rozmowy" fill="var(--plasma)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </Frame>

      <Frame title="Tokeny" note="Tokeny wejściowe i wyjściowe, dzień po dniu (źródło: kafelek „Tokeny” wyżej).">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="short" interval={xInterval} tick={axis} stroke="var(--border)" />
          <YAxis tick={axis} stroke="var(--border)" />
          <Tooltip formatter={number} {...tooltip} />
          <Legend wrapperStyle={{ color: "var(--muted)", fontSize: 12 }} />
          <Bar dataKey="wejscie" name="Wejściowe" stackId="tokeny" fill="var(--ion)" />
          <Bar dataKey="wyjscie" name="Wyjściowe" stackId="tokeny" fill="var(--plasma)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </Frame>

      <Frame
        title="Koszty (szacunek)"
        note={`Szacunek z tokenów i cen modeli z OpenRouter (USD).${
          data.costUnknownCalls > 0 ? ` Bez ${data.costUnknownCalls.toLocaleString("pl-PL")} wywołań, dla których nie znamy ceny.` : ""
        }`}
        empty={
          allCostUnknown && data.costMissing.length
            ? `Brak danych: nie znaleziono ceny w OpenRouter dla modelu: ${data.costMissing.join(", ")}.`
            : undefined
        }
      >
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="short" interval={xInterval} tick={axis} stroke="var(--border)" />
          <YAxis tick={axis} stroke="var(--border)" />
          <Tooltip formatter={usd} {...tooltip} />
          <Bar dataKey="koszt" name="Koszt (szacunek)" fill="var(--solar)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </Frame>
    </div>
  );
}
