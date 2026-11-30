// Rdzeń (NEXUS 2100): kula ze świecących cząstek otoczona obracającymi się pierścieniami, za całą aplikacją. Czysta logika bez canvas
// i bez DOM — rysuje ją app/core-orb.tsx. Cztery stany pochodzą z atrybutów na <html> (data-agent i data-phase), ruch niesie stan,
// a nie tylko kolor: spoczynek oddycha, myślenie wiruje, narzędzie puszcza fale wzdłuż kuli, gotowe rozbłyska i opada.
// Do czterech stanów pracy agenta dochodzą stany ekranu logowania (data-access na <html>): skanowanie, dobre i złe hasło.
export type CoreState = "idle" | "thinking" | "tool" | "done" | "scanning" | "granted" | "denied";
export type CoreTone = "ion" | "plasma" | "solar" | "danger";
export type Vec3 = { x: number; y: number; z: number };

export function coreState(agent: string | undefined | null, phase: string | undefined | null, access?: string | null): CoreState {
  // Logowanie ma pierwszeństwo (ekranu logowania nie ma jednocześnie z czatem): zła próba i blokada to „denied”.
  if (access === "scanning" || access === "granted") return access;
  if (access === "denied" || access === "locked") return "denied";
  if (phase === "thinking" || phase === "tool" || phase === "done") return phase;
  return agent === "working" ? "thinking" : "idle";
}

// Barwa stanu: myśli = plazma, narzędzie = słońce, skończył i spoczynek = jon (jak --phase-color w nexus.css).
export const CORE_STATE_TONE: Record<CoreState, CoreTone> = {
  idle: "ion",
  thinking: "plasma",
  tool: "solar",
  done: "ion",
  scanning: "ion",
  granted: "ion",
  denied: "danger",
};

// Prędkość obrotu kuli (rad/s) i pierścieni (mnożnik) w każdym stanie.
export const CORE_SPIN: Record<CoreState, number> = { idle: 0.12, thinking: 0.5, tool: 0.32, done: 0.2, scanning: 0.9, granted: 0.7, denied: 0.04 };
export const RING_SPEED: Record<CoreState, number> = { idle: 1, thinking: 3.2, tool: 1.8, done: 1.4, scanning: 4.5, granted: 2.6, denied: 0.15 };

// Kolory (RGB) jak jon / plazma / słońce w nexus.css (pilnuje tego test).
export const CORE_TONES: Record<"dark" | "light", Record<CoreTone, string>> = {
  dark: { ion: "94, 242, 255", plasma: "184, 107, 255", solar: "255, 211, 107", danger: "255, 92, 122" },
  light: { ion: "47, 75, 255", plasma: "212, 0, 155", solar: "255, 122, 0", danger: "192, 18, 47" },
};

export const parseTone = (value: string): [number, number, number] => {
  const [r, g, b] = value.split(",").map((part) => Number(part.trim()));
  return [r, g, b];
};
// Płynne przejście barwy między stanami (k 0–1), wynik jako napis „r, g, b” do rgba().
export function lerpTone(from: [number, number, number], to: [number, number, number], k: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, k));
  return [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as [number, number, number];
}
export const toneCss = (rgb: [number, number, number]): string => rgb.map((c) => Math.round(c)).join(", ");

// Równomiernie rozłożone punkty na kuli jednostkowej (spirala Fibonacciego): deterministyczne, bez skupisk na biegunach.
export function fibonacciSphere(count: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = count === 1 ? 0 : 1 - (2 * i) / (count - 1);
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    return { x: Math.cos(golden * i) * ring, y, z: Math.sin(golden * i) * ring };
  });
}

// Obrót wokół osi Y (ry), potem X (rx).
export function rotate(p: Vec3, ry: number, rx: number): Vec3 {
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  return { x: x1, y: p.y * cx - z1 * sx, z: p.y * sx + z1 * cx };
}

// Rzut perspektywiczny na ekran: bliższe punkty (większe z) są dalej od środka i oznaczone większą głębią (0 daleko, 1 blisko).
export function perspective(p: Vec3, radius: number, cx: number, cy: number, fov = 3): { x: number; y: number; depth: number } {
  const k = fov / (fov - p.z);
  return { x: cx + p.x * radius * k, y: cy + p.y * radius * k, depth: Math.min(1, Math.max(0, (p.z + 1) / 2)) };
}

// Rozbłysk po zakończeniu pracy: gwałtowne rozszerzenie kuli, które wygasa wykładniczo (0 przed rozbłyskiem i po długim czasie).
export const flashRadius = (sinceMs: number): number => (sinceMs >= 0 ? 0.42 * Math.exp(-sinceMs / 450) : 0);

// Promień powłoki dla cząstki na wysokości y (−1..1) w chwili t (s): oddech w spoczynku, drżenie przy myśleniu, fala biegnąca wzdłuż
// kuli przy narzędziu. Rozbłysk po zakończeniu dochodzi do każdego stanu.
export function shellRadius(state: CoreState, t: number, y: number, sinceDoneMs: number): number {
  // Odrzucone hasło: kula kurczy się i drży, a po chwili się uspokaja (bez rozbłysku — ten jest tylko na dobre wieści).
  if (state === "denied") {
    const since = Math.max(0, sinceDoneMs);
    return 1 - 0.07 * Math.exp(-since / 700) + 0.04 * Math.exp(-since / 500) * Math.sin(t * 40 + y * 5);
  }
  const base =
    state === "scanning"
      ? 1 + 0.05 * Math.sin(t * 6 + y * 3)
      : state === "thinking"
      ? 1 + 0.04 * Math.sin(t * 3 + y * 2)
      : state === "tool"
        ? 1 + 0.1 * Math.max(0, Math.sin(t * 5 - y * 4))
        : 1 + 0.03 * Math.sin(t * 0.9);
  return base + flashRadius(sinceDoneMs);
}

// Skręt kuli przy myśleniu: każda szerokość geograficzna obraca się o inny kąt, więc cząstki układają się w wir.
export const swirlAngle = (state: CoreState, y: number, t: number): number => (state === "thinking" ? y * (0.9 + 0.3 * Math.sin(t * 0.7)) : 0);

// Pierścień: okrąg w płaszczyźnie XY obrócony (spin wokół Y, tilt wokół X); promień względem kuli podaje wywołujący.
export function ringPoints(segments: number, spin: number, tilt: number): Vec3[] {
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return rotate({ x: Math.cos(a), y: Math.sin(a), z: 0 }, spin, tilt);
  });
}

// Pierścienie: promień względem kuli, nachylenie i kierunek obrotu (przeciwne kierunki dają wrażenie mechanizmu).
export const RINGS = [
  { scale: 1.3, tilt: 1.15, dir: 1 },
  { scale: 1.5, tilt: 0.45, dir: -1 },
  { scale: 1.72, tilt: -0.8, dir: 0.6 },
] as const;

// Liczba cząstek: mniej na małym ekranie (telefon nie dostaje wszystkiego, co wielki monitor).
export const particleCount = (side: number): number => (side < 420 ? 120 : side < 640 ? 180 : 240);
