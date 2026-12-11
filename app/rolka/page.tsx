import type { Metadata } from "next";
import { CLOSING, FEATURES, HERO, PRODUCT_NAME, PROBLEM } from "../../lib/landing";
import { FEATURE_FIRST, FEATURE_SIGILS, FEATURE_STEP, REEL_SCENES, REEL_SECONDS, SCENE_OUT, seconds, siteLabel } from "../../lib/reel";
import { vars } from "../landing/vars";
import ReelPlayer from "./reel-player";
import "./reel.css";

// Rolka: 15-sekundowa animacja z treści strony powitalnej (lib/landing.ts) do nagrania ekranu i wysłania. Publiczna (lib/auth/proxy.ts),
// bez danych, bez bazy i bez modelu, bez linku w menu. Adres bierze ze zmiennej NEXT_PUBLIC_SITE_URL (Next wstawia ją przy buildzie).
export const metadata: Metadata = {
  title: `Rolka · ${PRODUCT_NAME}`,
  robots: { index: false, follow: false },
};

export default function ReelPage() {
  const address = siteLabel(process.env.NEXT_PUBLIC_SITE_URL);
  const { problem, features, final } = REEL_SCENES;
  const scene = (start: number, end: number) => vars({ "--start": seconds(start), "--out": seconds(end - SCENE_OUT) });
  return (
    <main className="reel" style={vars({ "--total": seconds(REEL_SECONDS) })}>
      <ReelPlayer>
        <div className="reel-stage">
          <section className="reel-scene reel-problem" style={scene(problem.start, problem.end)} aria-label="Problem">
            <p className="reel-kicker">Dziś</p>
            <h2 className="reel-big">{PROBLEM.title}</h2>
          </section>

          <section className="reel-scene reel-features" style={scene(features.start, features.end)} aria-label="Co agent potrafi">
            <p className="reel-kicker">Co potrafi</p>
            <ul className="reel-list">
              {FEATURES.map((feature, index) => (
                <li key={feature.id} className="panel reel-card" style={vars({ "--at": seconds(FEATURE_FIRST + index * FEATURE_STEP) })}>
                  <span className="reel-sigil" aria-hidden="true">
                    {FEATURE_SIGILS[feature.id]}
                  </span>
                  <div>
                    <h3>{feature.title}</h3>
                    <p>{feature.short}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="reel-scene reel-final" style={scene(final.start, final.end)} aria-label="Agent">
            <h1 className="title reel-name" style={vars({ "--at": seconds(final.start) })}>
              {PRODUCT_NAME}
            </h1>
            <p className="reel-slogan" style={vars({ "--at": seconds(final.start + 0.5) })}>
              {HERO.titleStart} <span className="reel-slogan-accent">{HERO.titleAccent}</span>
            </p>
            <p className="reel-cta" style={vars({ "--at": seconds(final.start + 1.2) })}>
              {CLOSING.text}
            </p>
            {address && (
              <p className="reel-address" style={vars({ "--at": seconds(final.start + 1.9) })}>
                {address}
              </p>
            )}
          </section>

          <span className="reel-progress" aria-hidden="true" />
        </div>
      </ReelPlayer>
    </main>
  );
}
