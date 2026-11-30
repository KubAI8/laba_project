// Żywe tło „NEXUS 2100”: sieć neuronowa z punktów połączonych liniami. Czysta logika bez canvas i bez DOM,
// żeby dała się przetestować; rysuje ją app/neural-field.tsx. Prędkości są w pikselach na sekundę.
// z = głębokość: 0 daleko, 1 blisko (rozmiar, jasność, prędkość dryfu i przesunięcie paralaksy zależą od niej).
export type Node = { x: number; y: number; vx: number; vy: number; r: number; z: number };
export type AgentState = "idle" | "working";

export const MIN_NODES = 24;
export const MAX_NODES = 70;
export const LINK_DISTANCE = 150;
export const POINTER_DISTANCE = 190;
export const IDLE_SPEED = 1;
export const WORKING_SPEED = 3.6;

// Atrybut data-agent na <html> ustawia czat: „working” podczas pracy agenta, „idle” poza nią (brak = idle).
export function agentState(value: string | undefined | null): AgentState {
  return value === "working" ? "working" : "idle";
}

export function speedFor(state: AgentState): number {
  return state === "working" ? WORKING_SPEED : IDLE_SPEED;
}

// Liczba węzłów rośnie z powierzchnią okna, ale ma dolną i górną granicę (telefon nie zostaje pusty, duży monitor nie zwalnia).
export function nodeCount(width: number, height: number): number {
  return Math.min(MAX_NODES, Math.max(MIN_NODES, Math.round((width * height) / 24000)));
}

export function createNodes(count: number, width: number, height: number, random: () => number = Math.random): Node[] {
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const speed = 6 + random() * 14;
    return {
      x: random() * width,
      y: random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 0.8 + random() * 1.6,
      z: random(),
    };
  });
}

// ---- Głębia (3D): węzły leżą na różnych warstwach, a kursor „zagląda” w scenę — bliskie przesuwają się mocniej niż dalekie ----
export const MAX_PARALLAX = 64;
// Bliskie warstwy (od tej głębi) dostają miękką poświatę jak nieostre „bokeh” z pierwszego planu.
export const NEAR_DEPTH = 0.72;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const depthScale = (z: number): number => 0.35 + 2.15 * clamp01(z) ** 2;
export const depthAlpha = (z: number): number => 0.22 + 0.78 * clamp01(z);
export const depthSpeed = (z: number): number => 0.5 + clamp01(z); // środkowa warstwa (0,5) dryfuje z bazową prędkością

export type Look = { x: number; y: number };

// Gdzie patrzy kursor: -1..1 względem środka okna (0, 0 gdy kursora nie ma na stronie albo ruch jest wyłączony).
export function pointerLook(pointer: Point, width: number, height: number): Look {
  if (pointer.x < 0 || pointer.y < 0 || pointer.x > width || pointer.y > height || width <= 0 || height <= 0) return { x: 0, y: 0 };
  return { x: (pointer.x / width) * 2 - 1, y: (pointer.y / height) * 2 - 1 };
}

// Gdy kursora nie ma na stronie, scena sama się łagodnie kołysze (wolne, niezależne osie), więc głębia jest widoczna bez ruchu myszy.
export function idleLook(nowMs: number): Look {
  return { x: Math.sin(nowMs / 5200) * 0.55, y: Math.cos(nowMs / 7300) * 0.35 };
}

// Spojrzenie dąży do celu płynnie (jak energia), żeby ruch kursora nie szarpał tłem.
export function easeLook(current: Look, target: Look, dtSeconds: number): Look {
  return { x: easeEnergy(current.x, target.x, dtSeconds), y: easeEnergy(current.y, target.y, dtSeconds) };
}

// Węzeł rzutowany na ekran: przesunięty przeciw spojrzeniu proporcjonalnie do głębi (bliskie najmocniej, środkowa warstwa wcale),
// z promieniem skalowanym głębią. Pozycje fizyczne węzłów (x, y) zostają nietknięte.
export type Projected = { x: number; y: number; z: number; r: number };
export function project(node: Node, look: Look, maxShift: number = MAX_PARALLAX): Projected {
  const depth = (node.z - 0.5) * 2;
  return { x: node.x - look.x * maxShift * depth, y: node.y - look.y * maxShift * depth, z: node.z, r: node.r * depthScale(node.z) };
}

// Krok symulacji: węzły odbijają się od krawędzi okna. dt jest obcięte, żeby po powrocie z ukrytej karty sieć nie „skoczyła”.
export function stepNodes(nodes: Node[], dtSeconds: number, speed: number, width: number, height: number): void {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  for (const node of nodes) {
    const pace = dt * speed * depthSpeed(node.z);
    node.x += node.vx * pace;
    node.y += node.vy * pace;
    if (node.x < 0) {
      node.x = 0;
      node.vx = Math.abs(node.vx);
    } else if (node.x > width) {
      node.x = width;
      node.vx = -Math.abs(node.vx);
    }
    if (node.y < 0) {
      node.y = 0;
      node.vy = Math.abs(node.vy);
    } else if (node.y > height) {
      node.y = height;
      node.vy = -Math.abs(node.vy);
    }
  }
}

// Przezroczystość linii: 1 przy zetknięciu, 0 poza zasięgiem, kwadratowe wygaszanie (blisko mocno, daleko ledwo).
export function linkAlpha(distance: number, maxDistance: number = LINK_DISTANCE): number {
  if (!(distance < maxDistance)) return 0;
  const t = 1 - Math.max(distance, 0) / maxDistance;
  return t * t;
}

export function links<T extends Point>(nodes: T[], maxDistance: number = LINK_DISTANCE): { a: number; b: number; alpha: number }[] {
  const result: { a: number; b: number; alpha: number }[] = [];
  const maxSquared = maxDistance * maxDistance;
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const dx = nodes[a].x - nodes[b].x;
      const dy = nodes[a].y - nodes[b].y;
      // Pierwiastek tylko dla par w zasięgu: z ~2400 par na klatkę większość odpada po samym porównaniu kwadratów.
      if (dx * dx + dy * dy >= maxSquared) continue;
      const alpha = linkAlpha(Math.hypot(dx, dy), maxDistance);
      if (alpha > 0) result.push({ a, b, alpha });
    }
  }
  return result;
}

// Powtarzalny generator liczb (mulberry32): ten sam seed daje zawsze ten sam ciąg z [0, 1). Dzięki niemu tło bez ruchu ma
// zaprojektowany, identyczny przy każdym wejściu układ sieci, a nie przypadkową klatkę zatrzymanej animacji.
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Energia wygładza przejście między stanami (sieć rozpędza się i hamuje płynnie, a nie skokowo).
export function easeEnergy(current: number, target: number, dtSeconds: number): number {
  return current + (target - current) * Math.min(1, Math.max(dtSeconds, 0) * 3);
}

// ---- Synapsy narzędzi: impuls biegnie przez sieć od pola wpisywania do kolumny kroków, w kolorze narzędzia ----
export type Point = { x: number; y: number };
export type SynapseTone = "ion" | "plasma" | "solar";
export const SYNAPSE_EVENT = "nexus:synapse";
export const SYNAPSE_MS = 1100;
const MAX_HOPS = 40;

// Kolor impulsu według rodzaju narzędzia: pieniądze i nagrody = słońce, twórcze i „mistyczne” = plazma, wiedza i dane = jon.
const SOLAR_TOOLS = new Set(["policzCene", "zacheta", "waluty", "kalkulator"]);
const PLASMA_TOOLS = new Set(["generujObraz", "kartaDnia", "pogodaKosmiczna", "radaNaDzis", "roastMe", "zapiszProfil"]);
export function toolTone(name: string): SynapseTone {
  return SOLAR_TOOLS.has(name) ? "solar" : PLASMA_TOOLS.has(name) ? "plasma" : "ion";
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Ścieżka po węzłach: start w węźle najbliżej `from`, potem zawsze skok do sąsiada (w zasięgu połączenia), który jest
// najbliżej celu — tylko jeśli faktycznie przybliża. Zwraca indeksy węzłów (impuls śledzi je, choć węzły dryfują).
export function synapsePath(nodes: Point[], from: Point, to: Point, maxLink: number = LINK_DISTANCE): number[] {
  if (nodes.length === 0) return [];
  let current = nodes.reduce((best, node, i) => (distance(node, from) < distance(nodes[best], from) ? i : best), 0);
  const path = [current];
  for (let hop = 0; hop < MAX_HOPS && distance(nodes[current], to) > maxLink; hop++) {
    let next = -1;
    for (let i = 0; i < nodes.length; i++) {
      if (path.includes(i) || distance(nodes[current], nodes[i]) > maxLink) continue;
      if (distance(nodes[i], to) < distance(nodes[next === -1 ? current : next], to)) next = i;
    }
    if (next === -1) break;
    path.push(next);
    current = next;
  }
  return path;
}

// Punkt na łamanej w ułamku t (0–1) jej długości.
export function pointAlong(points: Point[], t: number): Point {
  if (points.length === 1) return points[0];
  const lengths = points.slice(1).map((point, i) => distance(points[i], point));
  let left = Math.min(1, Math.max(0, t)) * lengths.reduce((sum, length) => sum + length, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] === 0 ? 0 : Math.min(1, left / lengths[i]);
      return { x: points[i].x + (points[i + 1].x - points[i].x) * k, y: points[i].y + (points[i + 1].y - points[i].y) * k };
    }
    left -= lengths[i];
  }
  return points.at(-1)!;
}
