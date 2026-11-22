// Żywe tło „NEXUS 2100”: sieć neuronowa z punktów połączonych liniami. Czysta logika bez canvas i bez DOM,
// żeby dała się przetestować; rysuje ją app/neural-field.tsx. Prędkości są w pikselach na sekundę.
export type Node = { x: number; y: number; vx: number; vy: number; r: number };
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
    };
  });
}

// Krok symulacji: węzły odbijają się od krawędzi okna. dt jest obcięte, żeby po powrocie z ukrytej karty sieć nie „skoczyła”.
export function stepNodes(nodes: Node[], dtSeconds: number, speed: number, width: number, height: number): void {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  for (const node of nodes) {
    node.x += node.vx * dt * speed;
    node.y += node.vy * dt * speed;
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

export function links(nodes: Node[], maxDistance: number = LINK_DISTANCE): { a: number; b: number; alpha: number }[] {
  const result: { a: number; b: number; alpha: number }[] = [];
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const alpha = linkAlpha(Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y), maxDistance);
      if (alpha > 0) result.push({ a, b, alpha });
    }
  }
  return result;
}

// Energia wygładza przejście między stanami (sieć rozpędza się i hamuje płynnie, a nie skokowo).
export function easeEnergy(current: number, target: number, dtSeconds: number): number {
  return current + (target - current) * Math.min(1, Math.max(dtSeconds, 0) * 3);
}
