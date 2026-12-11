import { Fragment, type CSSProperties } from "react";
import { parseAnswer } from "../../lib/answer-format";
import { MAX_EMAILS } from "../../lib/email-split";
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
import { AccountMenu } from "../site-nav";
import LandingMotion from "./landing-motion";
import "./landing.css";

// Strona powitalna dla niezalogowanych pod „/” (zalogowany widzi tu czat — decyduje app/page.tsx).
// Komponent serwerowy bez bazy i bez modelu: cała treść jest w HTML, więc strona jest czytelna także bez JavaScriptu i bez ruchu.
// Linki to zwykłe <a> (pełne przejście), żeby ekran logowania startował od zera, jak po wejściu z adresu.
// Wygląd z elementów aplikacji (znak .title, .panel, .btn, menu Motyw/Ruch, tło NEXUS z layoutu), więc strona powitalna, logowanie
// i czat wyglądają jak jedna aplikacja.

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
const ANSWER_STEP = 45;

// Odpowiedź w tych samych klasach co w czacie (answer-category, answer-review z nexus.css) i rozłożona tym samym parserem
// (lib/answer-format.ts), więc na stronie wygląda tak jak w aplikacji.
function Demo() {
  const { category, lines, review } = parseAnswer(EXAMPLE_ANSWER);
  const draft = lines.map((line) => line.text).join(" ");
  const draftEnd = ANSWER_START + draft.split(" ").length * ANSWER_STEP;
  return (
    <figure className="panel pt-demo" aria-label="Przykład rozmowy z agentem">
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
          {category && (
            <span className="answer-category pt-appear" title="Kategoria wiadomości" style={vars({ "--d": `${ANSWER_START - 200}ms` })}>
              <span aria-hidden="true">◈ </span>
              {category}
            </span>
          )}
          <p>
            <span className="pt-sr">Agent: </span>
            <Typed text={draft} start={ANSWER_START} step={ANSWER_STEP} />
          </p>
          {review && (
            <span className="answer-review pt-appear" data-review={String(review.needsReview)} style={vars({ "--d": `${draftEnd + 300}ms` })}>
              <span className="answer-flag">
                <span aria-hidden="true">{review.needsReview ? "△ " : "✓ "}</span>
                {review.needsReview ? "Do weryfikacji" : "Bez weryfikacji"}
              </span>
              {review.note && <span className="answer-note">{review.note}</span>}
            </span>
          )}
        </div>
      </div>
      <div className="pt-composer" aria-hidden="true">
        <span>Wklej wiadomość klienta…</span>
        <span className="pt-composer-send">
          <svg viewBox="0 0 20 20" focusable="false">
            <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
    </figure>
  );
}

// Znak produktu: ta sama klasa .title co nagłówek czatu i ekran logowania.
function Wordmark() {
  return <span className="title pt-wordmark">{PRODUCT_NAME}</span>;
}

function Cta({ className = "" }: { className?: string }) {
  return (
    <a className={`btn pt-btn ${className}`} href={SIGNUP_HREF}>
      <span>{CTA_LABEL}</span>
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}

// Małe ilustracje do kafelków funkcji, z elementów czatu (chip kategorii, linia źródła, status weryfikacji, sigil narzędzia).
// Tytuły dokumentów, kategorie i priorytety są prawdziwe (docs/baza-wiedzy, lib/email-triage.ts). Dla czytnika ekranu ukryte.
function FeatureArt({ id }: { id: Feature["id"] }) {
  if (id === "szkic") {
    const documents = ["Cennik", "Promocje i zachęty", "Rezerwacja, zwroty i kontakt", "FAQ: jak wygląda współpraca"];
    return (
      <div className="pt-art pt-art-draft" aria-hidden="true">
        <div className="pt-loose">
          {documents.map((title, index) => (
            <span key={title} style={vars({ "--i": index })}>
              ▤ {title}
            </span>
          ))}
        </div>
        <div className="pt-mini">
          <span className="answer-category">◈ support</span>
          <span className="pt-mini-line" style={vars({ "--w": "92%" })} />
          <span className="pt-mini-line" style={vars({ "--w": "74%" })} />
          <span className="answer-source">◈ Źródło: Rezerwacja, zwroty i kontakt</span>
          <span className="answer-review" data-review="true">
            <span className="answer-flag">
              <span>△ </span>Do weryfikacji
            </span>
            <span className="answer-note">termin zwrotu</span>
          </span>
        </div>
      </div>
    );
  }
  if (id === "wycena") {
    return (
      <div className="pt-art pt-art-price" aria-hidden="true">
        <span className="pt-tool">
          <span className="pt-tool-sigil">Σ</span> policzCene
        </span>
        {[
          ["netto", "82%"],
          ["VAT", "18%"],
          ["brutto", "100%"],
        ].map(([label, width], index) => (
          <div key={label} className="pt-price-row" style={vars({ "--i": index, "--w": width })}>
            <span className="pt-price-label">{label}</span>
            <span className={index === 2 ? "pt-price-bar pt-price-bar-main" : "pt-price-bar"} />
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
    <div className="pt-art pt-art-triage" aria-hidden="true">
      {mails.map(([category, priority], index) => (
        <div key={category} className="pt-mail" data-priority={priority} style={vars({ "--i": index })}>
          <span className="pt-mail-dot" />
          <span className="pt-mail-category">{category}</span>
          <span className="pt-mail-priority">{priority}</span>
        </div>
      ))}
      <span className="pt-mail-more">najwyżej {MAX_EMAILS} naraz</span>
    </div>
  );
}

export default function Landing() {
  const questions = faq(rateLimitPerHour());
  return (
    <div className="landing" data-landing="">
      <InlineScript html={DEMO_SCRIPT} />

      <header className="pt-nav">
        <a className="pt-brand" href="/">
          <Wordmark />
        </a>
        <div className="pt-nav-actions">
          <a className="btn btn-ghost btn-small pt-nav-link" href={LOGIN_HREF}>
            Zaloguj się
          </a>
          <AccountMenu withLogout={false} />
        </div>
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
            <div className="panel pt-compare-card pt-compare-agent" data-reveal="right">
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
                <div className="panel pt-tile-card">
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
              Trzy kroki do pierwszego szkicu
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
              <p className="pt-audience-lead">Dla osób, które w małej firmie usługowej odpowiadają na wiadomości klientów. Na przykład gdy:</p>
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
          <div className="panel pt-closing-inner" data-reveal="rise">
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
          <Wordmark />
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
