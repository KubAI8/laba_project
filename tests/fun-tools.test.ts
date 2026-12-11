// Narzędzia „na luzie”: tarot, pogoda kosmiczna, rada na dziś — na udawanych odpowiedziach API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawTarot, kartaDnia } from "../lib/tarot.ts";
import { describeKp, getSpaceWeather } from "../lib/space-weather.ts";
import { getAdvice, radaNaDzis } from "../lib/advice.ts";
import { AGENT_INSTRUCTIONS } from "../lib/chat-instructions.ts";

const routes = (table: [string, number, unknown][]) =>
  (async (url: string | URL) => {
    const hit = table.find(([part]) => String(url).includes(part));
    return hit ? new Response(JSON.stringify(hit[2]), { status: hit[1] }) : new Response("{}", { status: 404 });
  }) as typeof fetch;
const offline = (async () => {
  throw new TypeError("fetch failed");
}) as typeof fetch;
const loose = (value: object) => value as Record<string, any>;
const card = (name: string, type = "major") => ({ name, type, meaning_up: `${name} up`, meaning_rev: `${name} rev`, desc: "długi esej" });

test("kartaDnia: 3 karty → pozycje, odwrócona karta bierze znaczenie odwrócone, bez długiego opisu", async () => {
  const flips = [0.9, 0.1, 0.9]; // ≥ 0.5 prosto, < 0.5 odwrócona
  const result = loose(await drawTarot(
    3,
    routes([["n=3", 200, { nhits: 3, cards: [card("The Fool"), card("Two of Cups", "minor"), card("The Sun")] }]]),
    () => flips.shift()!,
  ));
  assert.deepEqual(result.karty.map((k: any) => k.pozycja), ["przeszłość", "teraźniejszość", "przyszłość"]);
  assert.equal(result.karty[1].odwrocona, true);
  assert.equal(result.karty[1].znaczenie, "Two of Cups rev");
  assert.equal(result.karty[1].arkana, "małe");
  assert.equal(result.karty[0].znaczenie, "The Fool up");
  assert.ok(!JSON.stringify(result).includes("długi esej"));
  assert.match(result.uwaga, /zabaw/);
});

test("kartaDnia: zła liczba kart odrzucona przez schemat, awaria i zły format → czytelny błąd", async () => {
  const schema = kartaDnia.inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ liczbaKart: 2 }).success, false);
  assert.equal(schema.safeParse({ liczbaKart: 3 }).success, true);
  assert.match(loose(await drawTarot(1, offline)).blad, /nie odpowiada/);
  assert.match(loose(await drawTarot(1, routes([["n=1", 200, { cards: [] }]]))).blad, /nieoczekiwanym formacie/);
  assert.match(loose(await drawTarot(1, routes([["n=1", 503, {}]]))).blad, /błąd \(503\)/);
});

const kp = (time_tag: string, value: number, observed = "estimated", noaa_scale: string | null = null) =>
  ({ time_tag, kp: value, observed, noaa_scale });

test("pogodaKosmiczna: Kp teraz (okno 3 h, UTC) i maksimum w 24 h z godziną po polsku", async () => {
  const data = [
    kp("2026-11-17T06:00:00", 2, "observed"),
    kp("2026-11-17T09:00:00", 3.33),
    kp("2026-11-17T21:00:00", 6.33, "estimated", "G2"),
    kp("2026-11-19T00:00:00", 8, "predicted", "G4"), // poza 24 h — nie liczy się do maksimum
  ];
  const result = loose(await getSpaceWeather(routes([["k-index", 200, data]]), new Date("2026-11-17T10:30:00Z")));
  assert.equal(result.teraz.kp, 3.33);
  assert.equal(result.teraz.poziom, "spokojnie");
  assert.equal(result.maksimumW24h.kp, 6.33);
  assert.equal(result.maksimumW24h.skalaNoaa, "G2");
  assert.match(result.maksimumW24h.od, /wtorek, 17 listopada.*22:00/); // 21:00 UTC = 22:00 w Warszawie
  assert.match(result.maksimumW24h.zorzaWPolsce, /północy Polski/);
});

test("pogodaKosmiczna: progi skali i błędy", async () => {
  assert.equal(describeKp(4).poziom, "pole niespokojne");
  assert.equal(describeKp(5).poziom, "burza magnetyczna");
  assert.equal(describeKp(4.67).poziom, "burza magnetyczna"); // „5−” — NOAA daje tu już G1
  assert.equal(describeKp(4.33).poziom, "pole niespokojne");
  assert.match(describeKp(7.67).zorzaWPolsce, /całej Polsce/);
  assert.match(describeKp(1).zorzaWPolsce, /raczej nie/);
  assert.match(loose(await getSpaceWeather(offline)).blad, /nie odpowiada/);
  const stale = loose(await getSpaceWeather(routes([["k-index", 200, [kp("2020-01-01T00:00:00", 2)]]]), new Date("2026-11-17T10:00:00Z")));
  assert.match(stale.blad, /nie obejmują bieżącej godziny/);
});

test("radaNaDzis: temat znaleziony → rada z tematu; brak → losowa z pasujeDoTematu=false", async () => {
  const net = routes([
    ["search/work", 200, { total_results: "2", slips: [{ id: 1, advice: "Work less." }, { id: 2, advice: "Rest more." }] }],
    ["search/unicorn", 200, { message: { type: "notice", text: "No advice slips found matching that search term." } }],
    ["adviceslip.com/advice", 200, { slip: { id: 9, advice: "Keep it simple." } }],
  ]);
  const onTopic = loose(await getAdvice("work", net, () => 0.99));
  assert.equal(onTopic.rada, "Rest more.");
  assert.equal(onTopic.pasujeDoTematu, true);
  const offTopic = loose(await getAdvice("unicorn", net));
  assert.equal(offTopic.rada, "Keep it simple.");
  assert.equal(offTopic.pasujeDoTematu, false);
  assert.match(loose(await getAdvice(undefined, offline)).blad, /nie odpowiada/);
  const schema = radaNaDzis.inputSchema as unknown as { safeParse: (v: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ temat: "praca zawodowa" }).success, false); // tylko jedno angielskie słowo
  assert.equal(schema.safeParse({}).success, true);
});

test("instrukcja: narzędzia na luzie tylko na prośbę i z dopiskiem, że tarot to zabawa", () => {
  assert.match(AGENT_INSTRUCTIONS, /Na luzie \(tylko na wyraźną prośbę użytkownika — sam ich nie proponuj ani nie dorzucaj do planu\)/);
  assert.match(AGENT_INSTRUCTIONS, /kartaDnia:[^\n]*zabawa, nie porada/);
});
