import { Fragment } from "react";
import type { Metadata } from "next";
import { CLOSING, CTA_LABEL, FEATURES, HERO, PRODUCT_NAME, PROBLEM, SIGNUP_HREF, type Feature } from "../../lib/landing";
import { FEATURE_SIGILS, REEL_SCENES, REEL_SECONDS, SCENE_OUT, seconds, siteLabel, slideTimes } from "../../lib/reel";
import { vars } from "../landing/vars";
import ReelPlayer from "./reel-player";
import "./reel.css";

// Rolka: 15-sekundowa animacja z treści strony powitalnej (lib/landing.ts) do nagrania ekranu i wysłania. Publiczna (lib/auth/proxy.ts),
// bez danych, bez bazy i bez modelu, bez linku w menu. Adres bierze ze zmiennej NEXT_PUBLIC_SITE_URL (Next wstawia ją przy buildzie).
export const metadata: Metadata = {
  title: `Rolka · ${PRODUCT_NAME}`,
  robots: { index: false, follow: false },
};

// Elementy wchodzą po kolei: --k to numer w scenie (CSS: opóźnienie = początek sceny + k × krok).
const k = (index: number) => vars({ "--k": index });

// Tytuły prawdziwych dokumentów bazy wiedzy (docs/baza-wiedzy), które „fruwają” w scenie problemu.
const DOCS = ["Cennik", "Promocje i zachęty", "Rezerwacja, zwroty i kontakt", "FAQ: jak wygląda współpraca"];

// Małe ilustracje slajdów z elementów czatu (chip kategorii, linia źródła, status weryfikacji) — tak samo jak kafelki na stronie powitalnej.
function SlideArt({ id }: { id: Feature["id"] }) {
  if (id === "szkic") {
    return (
      <div className="reel-art reel-art-draft" aria-hidden="true">
        <div className="reel-chips">
          {DOCS.slice(0, 3).map((title, index) => (
            <span key={title} className="reel-chip reel-item" style={k(index)}>
              ▤ {title}
            </span>
          ))}
        </div>
        <div className="reel-draft">
          <span className="answer-category reel-item" style={k(3)}>
            ◈ sales
          </span>
          <span className="reel-line reel-grow" style={vars({ "--k": 4, "--w": "94%" })} />
          <span className="reel-line reel-grow" style={vars({ "--k": 5, "--w": "76%" })} />
          <span className="answer-source reel-item" style={k(6)}>
            ◈ Źródło: Cennik
          </span>
          <span className="answer-review reel-item" data-review="true" style={k(7)}>
            <span className="answer-flag">
              <span>△ </span>Do weryfikacji
            </span>
          </span>
        </div>
      </div>
    );
  }
  if (id === "wycena") {
    return (
      <div className="reel-art reel-art-price" aria-hidden="true">
        <span className="reel-tool reel-item" style={k(0)}>
          <span className="reel-tool-sigil">Σ</span> policzCene
        </span>
        {[
          ["cena", "78%"],
          ["VAT", "22%"],
          ["suma", "100%"],
        ].map(([label, width], index) => (
          <div key={label} className="reel-price-row">
            <span className="reel-price-label reel-item" style={k(index + 1)}>
              {label}
            </span>
            <span className={index === 2 ? "reel-line reel-grow reel-line-main" : "reel-line reel-grow"} style={vars({ "--k": index + 1, "--w": width })} />
          </div>
        ))}
      </div>
    );
  }
  const mails = [
    ["reklamacja", "wysoki"],
    ["oferta i ceny", "średni"],
    ["inne", "niski"],
  ];
  return (
    <div className="reel-art reel-art-triage" aria-hidden="true">
      {mails.map(([category, priority], index) => (
        <div key={category} className="reel-mail reel-item" data-priority={priority} style={k(index)}>
          <span className="reel-mail-dot" />
          <span>{category}</span>
          <span className="reel-mail-priority">{priority}</span>
        </div>
      ))}
      <span className="reel-more reel-item" style={k(3)}>
        najwyżej 10 maili naraz
      </span>
    </div>
  );
}

export default function ReelPage() {
  const address = siteLabel(process.env.NEXT_PUBLIC_SITE_URL);
  const { problem, final } = REEL_SCENES;
  const slides = slideTimes(FEATURES.length);
  const timing = (start: number, end: number) => vars({ "--start": seconds(start), "--out": seconds(end - SCENE_OUT) });
  return (
    <main className="reel" style={vars({ "--total": seconds(REEL_SECONDS) })}>
      <ReelPlayer>
        <div className="reel-stage">
          <section className="reel-scene reel-problem" style={timing(problem.start, problem.end)} aria-label="Problem">
            <p className="reel-kicker">Dziś</p>
            <h2 className="reel-big">
              {PROBLEM.title.split(" ").map((word, index) => (
                <Fragment key={index}>
                  {index > 0 ? " " : null}
                  <span className="reel-word reel-item" style={k(index)}>
                    {word}
                  </span>
                </Fragment>
              ))}
            </h2>
            <div className="reel-scatter" aria-hidden="true">
              {DOCS.map((title, index) => (
                <span key={title} className="reel-doc" style={vars({ "--k": index + 4, "--r": `${[-5, 4, -3, 6][index]}deg`, "--fx": index % 2 ? "40%" : "-40%" })}>
                  ▤ {title}
                </span>
              ))}
            </div>
          </section>

          <section className="reel-features" aria-label="Co agent potrafi">
            {FEATURES.map((feature, index) => (
              <article key={feature.id} className="reel-scene reel-slide" style={timing(slides[index].start, slides[index].end)}>
                <p className="reel-kicker">
                  <span>
                    {index + 1} / {FEATURES.length}
                  </span>
                  Co potrafi
                </p>
                <h3 className="reel-big reel-slide-title">
                  <span className="reel-sigil" aria-hidden="true">
                    {FEATURE_SIGILS[feature.id]}
                  </span>{" "}
                  {feature.title}
                </h3>
                <p className="reel-slide-text">{feature.short}</p>
                <SlideArt id={feature.id} />
              </article>
            ))}
          </section>

          <section className="reel-scene reel-final" style={timing(final.start, final.end)} aria-label="Agent">
            <h1 className="title reel-name reel-item" style={k(0)}>
              {PRODUCT_NAME}
            </h1>
            <p className="reel-slogan reel-item" style={k(1)}>
              {HERO.titleStart} <span className="reel-slogan-accent">{HERO.titleAccent}</span>
            </p>
            <p className="reel-cta reel-item" style={k(2)}>
              {CLOSING.text}
            </p>
            <a className="btn reel-pill reel-item" href={SIGNUP_HREF} style={k(3)}>
              {CTA_LABEL} <span aria-hidden="true">→</span>
            </a>
            {address && (
              <p className="reel-address reel-item" style={k(4)}>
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
