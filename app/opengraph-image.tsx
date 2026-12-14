import { ImageResponse } from "next/og";
import { BrandMark } from "../lib/brand-art";
import { HERO, META, PRODUCT_NAME } from "../lib/landing";
import { siteLabel } from "../lib/reel";
import { BRAND } from "../lib/site";

// Podgląd linku (Facebook, Messenger, Slack, WhatsApp…): 1200 × 630, ciemne tło NEXUS z poświatami, znak „◉”, nazwa agenta
// i główne hasło ze strony powitalnej (lib/landing.ts). Domyślny krój obrazów next/og — hasło nie ma polskich liter specjalnych.
export const alt = `${PRODUCT_NAME}: ${HERO.titleStart} ${HERO.titleAccent}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const address = siteLabel(process.env.NEXT_PUBLIC_SITE_URL);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 88px",
          color: BRAND.text,
          background: `radial-gradient(circle at 12% 8%, rgba(184,107,255,0.34), rgba(4,5,12,0) 46%), radial-gradient(circle at 92% 98%, rgba(94,242,255,0.26), rgba(4,5,12,0) 48%), ${BRAND.bg}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <BrandMark size={96} background={false} />
          <div style={{ display: "flex", fontSize: 72, fontWeight: 700, letterSpacing: 18, color: BRAND.ion }}>{PRODUCT_NAME.toUpperCase()}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44, fontSize: 82, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>
          <div style={{ display: "flex" }}>{HERO.titleStart}</div>
          <div style={{ display: "flex", color: BRAND.solar }}>{HERO.titleAccent}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 40, fontSize: 32, color: BRAND.muted }}>
          <div style={{ display: "flex" }}>{META.title.split("·")[1]?.trim() ?? ""}</div>
          {address ? <div style={{ display: "flex", color: BRAND.solar, letterSpacing: 2 }}>{address}</div> : null}
        </div>
      </div>
    ),
    { ...size },
  );
}
