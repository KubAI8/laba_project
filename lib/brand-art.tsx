// Obrazy marki rysowane kodem (next/og): znak „◉” z nagłówka aplikacji — pierścień w gradiencie cyjan → fiolet → złoto i jasna kropka.
// Używają go ikona (app/icon.tsx, app/apple-icon.tsx) i obraz podglądu linku (app/opengraph-image.tsx).
import { BRAND } from "./site";

const ring = `linear-gradient(135deg, ${BRAND.ion}, ${BRAND.plasma} 55%, ${BRAND.solar})`;

// size = bok kwadratu w pikselach; zaokrąglenie tła tylko dla ikon (podgląd linku rysuje znak bez tła).
export function BrandMark({ size, background = true }: { size: number; background?: boolean }) {
  const outer = Math.round(size * (background ? 0.66 : 1));
  const inner = Math.round(outer * 0.56);
  const dot = Math.round(outer * 0.22);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: background ? BRAND.bg : "transparent",
        borderRadius: background ? Math.round(size * 0.22) : 0,
      }}
    >
      <div style={{ width: outer, height: outer, borderRadius: "50%", background: ring, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: inner, height: inner, borderRadius: "50%", background: BRAND.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: dot, height: dot, borderRadius: "50%", background: BRAND.ion }} />
        </div>
      </div>
    </div>
  );
}
