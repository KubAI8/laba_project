import { Fragment, type CSSProperties } from "react";
import { rateLimitPerHour } from "../../lib/rate-limit";
import {
  AUDIENCE,
  CLOSING,
  CTA_LABEL,
  EXAMPLE_ANSWER,
  EXAMPLE_PROMPT,
  FEATURES,
  FOOTER,
  HERO,
  LOGIN_HREF,
  PROBLEM,
  PRODUCT_NAME,
  SIGNUP_HREF,
  STEPS,
  faq,
  type Feature,
} from "../../lib/landing";
import InlineScript from "../inline-script";
import LandingMotion from "./landing-motion";
import "./landing.css";

// Strona powitalna dla niezalogowanych pod „/” (zalogowany widzi tu czat — decyduje app/page.tsx).
// Komponent serwerowy bez bazy i bez modelu: cała treść jest w HTML, więc strona jest czytelna także bez JavaScriptu i bez ruchu.
// Linki to zwykłe <a> (pełne przejście), żeby ekran logowania startował od zera, jak po wejściu z adresu.

// Wykonuje się przy wczytaniu HTML, przed pierwszym malowaniem: od tej chwili CSS może schować słowa rozmowy do czasu, aż karta
// wejdzie na ekran. Zabezpieczenie: gdyby skrypt strony się nie wczytał, po 12 s rozmowa i tak się pokaże.
const DEMO_SCRIPT = `(function(){document.documentElement.setAttribute("data-pt-js","");setTimeout(function(){var d=document.querySelector(".pt-demo");if(d)d.classList.add("pt-in")},12000)})()`;

const vars = (values: Record<string, string | number>) => values as CSSProperties;

// Słowa „piszą się” po kolei: każde ma własne opóźnienie (CSS, tylko przezroczystość i przesunięcie). Spacje zostają w tekście,
// więc zaznaczenie i czytnik ekranu dostają zwykłe zdanie.
function Typed({ text, start, step }: { text: string; start: number; step: number }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={index}>
          <span className="pt-w" style={vars({ "--d": `${start + index * step}ms` })}>
            {word}
          </span>
          {index < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}

const QUESTION_START = 450;
const QUESTION_STEP = 75;
const ANSWER_START = QUESTION_START + EXAMPLE_PROMPT.split(" ").length * QUESTION_STEP + 1500;
const ANSWER_STEP = 55;

function Demo() {
  const firstWords = EXAMPLE_ANSWER[0].split(" ").length;
  return (
    <figure className="pt-demo" aria-label="Przykład rozmowy z agentem">
      <figcaption className="pt-demo-caption">
        <span className="pt-dot" aria-hidden="true" /> Przykład
      </figcaption>
      <div className="pt-demo-body">
        <p className="pt-bubble pt-bubble-user">
          <span className="pt-sr">Ty: </span>
          <Typed text={EXAMPLE_PROMPT} start={QUESTION_START} step={QUESTION_STEP} />
        </p>
        <div className="pt-bubble pt-bubble-agent" style={vars({ "--d": `${ANSWER_START - 1300}ms` })}>
          <span className="pt-typing" aria-hidden="true" style={vars({ "--d": `${ANSWER_START - 1300}ms` })}>
            <i />
            <i />
            <i />
          </span>
          <p>
            <span className="pt-sr">Agent: </span>
            <Typed text={EXAMPLE_ANSWER[0]} start={ANSWER_START} step={ANSWER_STEP} />
          </p>
          <p>
            <Typed text={EXAMPLE_ANSWER[1]} start={ANSWER_START + firstWords * ANSWER_STEP + 350} step={ANSWER_STEP} />
          </p>
        </div>
      </div>
      <div className="pt-composer" aria-hidden="true">
        <span>Wklej swoje zadania…</span>
        <span className="pt-composer-send">
          <svg viewBox="0 0 20 20" focusable="false">
            <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
    </figure>
  );
}

function Logo() {
  return (
    <svg className="pt-logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <rect x="8" y="9" width="16" height="3" rx="1.5" fill="var(--pt-accent)" />
      <rect x="8" y="15" width="12" height="3" rx="1.5" fill="currentColor" fillOpacity="0.75" />
      <rect x="8" y="21" width="9" height="3" rx="1.5" fill="currentColor" fillOpacity="0.45" />
    </svg>
  );
}

function Cta({ className = "" }: { className?: string }) {
  return (
    <a className={`pt-btn ${className}`} href={SIGNUP_HREF}>
      <span>{CTA_LABEL}</span>
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}

// Małe ilustracje do kafelków funkcji: same kształty CSS, opisane tekstem kafelka (dla czytnika ekranu są ukryte).
function FeatureArt({ id }: { id: Feature["id"] }) {
  if (id === "plan") {
    const loose = ["raport", "kurs SQL", "mail do promotora", "zakupy", "prezentacja", "pranie", "rozdział 3", "rachunki"];
    return (
      <div className="pt-art pt-art-plan" aria-hidden="true">
        <div className="pt-loose">
          {loose.map((item, index) => (
            <span key={item} style={vars({ "--i": index })}>
              {item}
            </span>
          ))}
        </div>
        <div className="pt-evenings">
          {[1, 2, 3].map((evening) => (
            <div key={evening} className="pt-evening" style={vars({ "--i": evening })}>
              <span className="pt-evening-label">Wieczór {evening}</span>
              <span className="pt-slot pt-slot-main" />
              <span className="pt-slot" />
              <span className="pt-slot" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="pt-art pt-art-day" aria-hidden="true">
      <div className="pt-day">
        <span className="pt-day-work">praca 9–17</span>
        <span className="pt-day-free">wieczór</span>
      </div>
      <div className="pt-day-scale">
        <span>8</span>
        <span>12</span>
        <span>16</span>
        <span>20</span>
      </div>
      <div className="pt-memory">
        <span className="pt-memory-label">Zapamiętane</span>
        <span className="pt-memory-item">godziny pracy: 9–17</span>
        <span className="pt-memory-item">zajęcia: wtorek 18–20</span>
      </div>
    </div>
  );
}

export default function Landing() {
  const questions = faq(rateLimitPerHour());
  return (
    <div className="landing" data-landing="">
      <InlineScript html={DEMO_SCRIPT} />
      <div className="pt-backdrop" aria-hidden="true">
        <span className="pt-glow pt-glow-a" />
        <span className="pt-glow pt-glow-b" />
        <span className="pt-glow pt-glow-c" />
        <span className="pt-weekgrid" />
      </div>

      <header className="pt-nav">
        <a className="pt-brand" href="/">
          <Logo />
          <span>{PRODUCT_NAME}</span>
        </a>
        <a className="pt-nav-link" href={LOGIN_HREF}>
          Zaloguj się
        </a>
      </header>

      <main id="tresc">
        <section className="pt-hero" aria-labelledby="pt-title">
          <div className="pt-hero-copy">
            <p className="pt-eyebrow">{HERO.eyebrow}</p>
            <h1 id="pt-title" className="pt-title">
              <span className="pt-title-line">{HERO.titleStart}</span>{" "}
              <span className="pt-title-line pt-title-accent">{HERO.titleAccent}</span>
            </h1>
            <p className="pt-lead">{HERO.lead}</p>
            <div className="pt-hero-actions">
              <Cta />
              <a className="pt-text-link" href={LOGIN_HREF}>
                Mam już konto
              </a>
            </div>
            <p className="pt-note">{HERO.note}</p>
          </div>
          <Demo />
        </section>

        <section className="pt-section pt-problem" aria-labelledby="pt-problem-title">
          <h2 id="pt-problem-title" className="pt-h2" data-reveal="up">
            {PROBLEM.title}
          </h2>
          <div className="pt-compare">
            <div className="pt-compare-card pt-compare-today" data-reveal="left">
              <p className="pt-label">Dziś</p>
              <p>{PROBLEM.today}</p>
              <svg className="pt-tangle" viewBox="0 0 220 60" aria-hidden="true" focusable="false">
                <path
                  d="M4 40c20-34 38 18 56-8s14-30 34-6 22 28 40 2 20-26 38-4 18 20 44-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="pt-compare-arrow" aria-hidden="true" data-reveal="fade">
              <svg viewBox="0 0 40 40" focusable="false">
                <path d="M8 20h22M23 12l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="pt-compare-card pt-compare-agent" data-reveal="right">
              <p className="pt-label pt-label-accent">Z agentem</p>
              <p>{PROBLEM.withAgent}</p>
              <svg className="pt-straight" viewBox="0 0 220 60" aria-hidden="true" focusable="false">
                <path d="M4 14h150M4 30h110M4 46h70" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </section>

        <section className="pt-section pt-features" aria-labelledby="pt-features-title">
          <div className="pt-section-head" data-reveal="up">
            <p className="pt-kicker">Co potrafi</p>
            <h2 id="pt-features-title" className="pt-h2">
              W czym agent pomaga
            </h2>
          </div>
          <div className="pt-bento">
            {FEATURES.map((feature, index) => (
              <article key={feature.id} className={`pt-tile pt-tile-${feature.id}`} data-reveal="rise" style={vars({ "--i": index })}>
                <div className="pt-tile-card">
                  <FeatureArt id={feature.id} />
                  <div className="pt-tile-text">
                    <h3>{feature.title}</h3>
                    <p>{feature.text}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="pt-section pt-steps-section" aria-labelledby="pt-steps-title">
          <div className="pt-section-head" data-reveal="up">
            <p className="pt-kicker">Jak to działa</p>
            <h2 id="pt-steps-title" className="pt-h2">
              Trzy kroki do pierwszego planu
            </h2>
          </div>
          <div className="pt-steps-wrap" data-reveal="fade">
            <span className="pt-steps-line" aria-hidden="true" />
            <ol className="pt-steps">
            {STEPS.map((step, index) => (
              <li key={step.title} className="pt-step" style={vars({ "--i": index })}>
                <span className="pt-step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
            </ol>
          </div>
        </section>

        <section className="pt-section pt-audience" aria-labelledby="pt-audience-title">
          <div className="pt-audience-grid">
            <div className="pt-section-head pt-audience-head" data-reveal="left">
              <h2 id="pt-audience-title" className="pt-h2">
                Dla kogo to jest
              </h2>
              <p className="pt-audience-lead">Dla osób, które pracują na etacie i uczą się wieczorami. Na przykład gdy:</p>
            </div>
            <ul className="pt-situations">
              {AUDIENCE.map((situation, index) => (
                <li key={situation} data-reveal={index % 2 ? "left" : "right"} style={vars({ "--i": index })}>
                  {situation}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="pt-section pt-faq" aria-labelledby="pt-faq-title">
          <div className="pt-faq-grid">
            <div className="pt-section-head" data-reveal="up">
              <p className="pt-kicker">Pytania i odpowiedzi</p>
              <h2 id="pt-faq-title" className="pt-h2">
                Zanim założysz konto
              </h2>
            </div>
            <div className="pt-faq-list">
              {questions.map((item, index) => (
                <details key={item.question} className="pt-faq-item" data-reveal="up" style={vars({ "--i": index })}>
                  <summary>
                    <span>{item.question}</span>
                    <span className="pt-faq-icon" aria-hidden="true" />
                  </summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pt-closing" aria-labelledby="pt-closing-title">
          <div className="pt-closing-inner" data-reveal="rise">
            <h2 id="pt-closing-title" className="pt-closing-title">
              {CLOSING.title}
            </h2>
            <p>{CLOSING.text}</p>
            <Cta className="pt-btn-large" />
          </div>
        </section>
      </main>

      <footer className="pt-footer">
        <a className="pt-brand" href="/">
          <Logo />
          <span>{PRODUCT_NAME}</span>
        </a>
        <p>{FOOTER}</p>
        <a className="pt-text-link" href={LOGIN_HREF}>
          Zaloguj się
        </a>
      </footer>

      <LandingMotion />
    </div>
  );
}
