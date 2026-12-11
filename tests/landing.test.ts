// Strona powitalna agenta pod „/” dla niezalogowanych: dostęp, treść zgodna z PRODUKT.md i z kodem, ruch tylko gdy wolno.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { AUDIENCE, CLOSING, EXAMPLE_ANSWER, EXAMPLE_PROMPT, FEATURES, FOOTER, HERO, META, PRODUCT_NAME, PROBLEM, STEPS, faq } from "../lib/landing.ts";
import { DEFAULT_RATE_LIMIT } from "../lib/rate-limit.ts";

const allText = () =>
  [
    META.title,
    META.description,
    ...Object.values(HERO),
    ...Object.values(PROBLEM),
    ...FEATURES.flatMap((feature) => [feature.title, feature.text, feature.short]),
    ...STEPS.flatMap((step) => [step.title, step.text]),
    ...AUDIENCE,
    ...faq(DEFAULT_RATE_LIMIT).flatMap((item) => [item.question, item.answer]),
    ...Object.values(CLOSING),
    FOOTER,
    EXAMPLE_PROMPT,
    EXAMPLE_ANSWER,
  ].join("\n");

test("dostęp: bez logowania przechodzi tylko „/”, a strona decyduje na serwerze: niezalogowany = strona powitalna, zalogowany = czat", () => {
  const proxy = read("lib/auth/proxy.ts");
  assert.match(proxy, /const isLanding = path === "\/";/);
  assert.doesNotMatch(proxy, /isLanding = [^;]*startsWith/, "żadnych prefiksów — /misje, /dashboard, /admin dalej prowadzą na /login");
  const page = read("app/page.tsx");
  const gate = page.indexOf("if (!(await getUser())) return <Landing />;");
  assert.ok(gate > 0);
  assert.ok(page.indexOf("getUserDb()") > gate && page.indexOf("getSupabase()") > gate, "baza dopiero po sprawdzeniu sesji");
  assert.match(page, /<Chat\s/, "zalogowany nadal widzi czat");
  assert.match(page, /export async function generateMetadata\(\) \{\s*return \(await getUser\(\)\) \? \{\} : \{ title: META\.title, description: META\.description \};/);
});

test("strona powitalna nie czyta bazy i nie woła modelu", () => {
  for (const file of ["app/landing/landing.tsx", "lib/landing.ts", "app/landing/landing-motion.tsx"]) {
    const source = read(file);
    assert.doesNotMatch(source, /supabase|getUserDb|getSupabase|from "ai"|openrouter|fetch\(/i, file);
  }
});

test("treść: przykładowe pytanie z PRODUKT.md, bez wykrzykników i bez obietnicy porannych wiadomości, której kod nie spełnia", () => {
  assert.ok(read("PRODUKT.md").includes(`Przykładowe pytanie do agenta: ${EXAMPLE_PROMPT}`));
  const text = allText();
  assert.doesNotMatch(text, /!/, "bez wykrzykników");
  assert.doesNotMatch(text, /co rano|przysyła|powiadomie|e-mailem co/i, "aplikacja niczego sama nie wysyła");
  assert.doesNotMatch(text, /opini|użytkownik(ów|i) już|\d\s*zł\b|Studio Nova/i, "bez wymyślonych opinii, liczb użytkowników, kwot i nazwy firmy");
  assert.ok(FEATURES.length >= 1 && FEATURES.length <= 3);
});

test("treść ma pokrycie w kodzie: baza wiedzy, policzCene, Triage do 10 maili, brak wysyłania, limit z tej samej funkcji co serwer", async () => {
  const agent = read("app/api/agent/route.ts");
  assert.match(agent, /searchKnowledge: createKnowledgeTool\(/);
  assert.match(agent, /policzCene/);
  const { AGENT_INSTRUCTIONS } = await import("../lib/chat-instructions.ts");
  assert.match(AGENT_INSTRUCTIONS, /Gdy bazie nie ma stawki VAT, pomiń stawkaVatProc/);
  assert.match(FEATURES.find((feature) => feature.id === "wycena")!.text, /Gdy w cenniku nie ma stawki VAT, nie zgaduje jej/, "strona nie obiecuje rozbicia na netto i VAT, gdy bazie brakuje stawki");
  const { AGENT_RULES } = await import("../lib/agent-rules.ts");
  assert.match(AGENT_RULES, /Przygotowujesz wyłącznie szkic\. Nie wysyłasz wiadomości/);
  assert.match(AGENT_RULES, /Nie obiecujesz działań ani wyników \(zwrotu, terminu, rabatu/);
  const { MAX_EMAILS } = await import("../lib/email-split.ts");
  assert.equal(MAX_EMAILS, 10);
  assert.match(FEATURES.find((feature) => feature.id === "triage")!.title, new RegExp(`Do ${MAX_EMAILS} maili`));
  assert.match(read("app/email-triage/page.tsx"), /if \(!\(await getUser\(\)\)\) redirect\("\/login"\)/);
  assert.match(read("app/upload/page.tsx"), /Dokumenty dodaje tylko administrator/, "FAQ: bazę uzupełnia administrator");
  assert.match(read("app/landing/landing.tsx"), /faq\(rateLimitPerHour\(\)\)/);
  assert.match(faq(7).find((item) => /limity/.test(item.question))!.answer, /najwyżej 7 zapytań/);
  assert.match(read("app/history/history-item.tsx"), /label: "Usuń"/, "FAQ: rozmowy da się usunąć w Historii");
  assert.match(read("app/profile/profile-editor.tsx"), /label: "Usuń"/, "FAQ: zapamiętane informacje da się usunąć w Profilu");
});

test("budowa: jeden h1, dwa przyciski „Zacznij za darmo” do rejestracji, link do logowania, ten sam przykład w czacie", () => {
  const page = read("app/landing/landing.tsx");
  assert.equal(page.match(/<h1\b/g)?.length, 1);
  assert.equal(page.match(/<Cta\b/g)?.length, 2, "na górze i na dole");
  assert.match(read("lib/landing.ts"), /SIGNUP_HREF = "\/login\?konto=nowe"/);
  assert.match(read("app/login/page.tsx"), /initialMode=\{params\.konto === "nowe" \? "signup" : "login"\}/);
  assert.match(read("app/login/login-form.tsx"), /useState<Mode>\(initialMode\)/);
  assert.match(read("app/landing/landing.tsx"), /<figcaption className="pt-demo-caption">[\s\S]*Przykład\s*<\/figcaption>/, "animacja podpisana „Przykład”");
});

test("ruch: tylko transform i opacity, chowanie wyłącznie w bloku ruchu i przy włączonym przełączniku", () => {
  const css = read("app/landing/landing.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const motionAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(motionAt > 0);
  const calm = css.slice(0, motionAt);
  assert.ok(!/animation:(?!\s*none;)/.test(calm), "poza blokiem ruchu nic się nie animuje (wolno tylko wyłączyć animację)");
  for (const rule of calm.match(/[^{}]+\{[^{}]*opacity: 0;[^{}]*\}/g) ?? []) {
    const selector = rule.slice(0, rule.indexOf("{")).trim();
    assert.ok(/::(before|after)$/.test(selector), `poza blokiem ruchu schowana jest tylko ozdoba po najechaniu, a nie treść: ${selector}`);
  }
  for (const rule of css.slice(motionAt).match(/[^{}]+\{[^{}]*opacity: 0;[^{}]*\}/g) ?? []) {
    if (/^\s*(from|0%|\d+%)/.test(rule)) continue;
    assert.match(rule, /html(\[data-pt-js\])?:not\(\[data-motion="off"\]\)/, `ukrywanie tylko przy włączonym ruchu: ${rule.trim().slice(0, 80)}`);
  }
  for (const transition of css.match(/transition:[^;]+;/g) ?? []) {
    assert.doesNotMatch(transition.replace(/var\(--pt-ease\)|cubic-bezier\([^)]*\)/g, ""), /(?<![\w-])(?!opacity|transform|ease|s\b)[a-z-]{3,}(?=\s+[\d.]+s)/, transition);
  }
  for (const frames of css.match(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g) ?? []) {
    for (const property of frames.match(/([a-z-]+):/g) ?? []) assert.ok(["opacity:", "transform:"].includes(property), `${property} w ${frames.slice(0, 30)}`);
  }
  assert.match(css, /html\[data-pt-js\]:not\(\[data-motion="off"\]\) \.pt-demo\.pt-in \.pt-w \{/, "rozmowa pisze się dopiero na ekranie");
  assert.match(read("app/landing/landing.tsx"), /setTimeout\(function\(\)\{var d=document\.querySelector\("\.pt-demo"\);if\(d\)d\.classList\.add\("pt-in"\)\},12000\)/, "bez skryptu strony rozmowa i tak się pokaże");
  const motion = read("app/landing/landing-motion.tsx");
  assert.match(motion, /if \(!page \|\| motionDisabled\(\)/, "bez ruchu skrypt niczego nie chowa");
  assert.match(css, /\.landing \.btn \{\s*transition: transform 0\.25s var\(--pt-ease\);/, "przycisk aplikacji bez płynącego gradientu");
  assert.match(css, /\.landing \.pt-wordmark \{[^}]*animation: none;/, "znak bez migotania gradientu");
});

test("jeden wygląd z aplikacją: tło NEXUS, zmienne motywu, .panel i .btn, menu Motyw/Ruch — bez osobnej palety", () => {
  const css = read("app/landing/landing.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i, "żadnych własnych kolorów: tylko zmienne aplikacji");
  assert.doesNotMatch(css, /html:has\(\.landing\)|:root \{/, "strona nie chowa tła NEXUS i nie definiuje motywu");
  for (const token of ["--text", "--muted", "--border", "--solar", "--surface-strong", "--user-1", "--msg-ai-bg"]) {
    assert.ok(css.includes(`var(${token})`), token);
  }
  for (const file of ["app/core-orb.tsx", "app/neural-field.tsx"]) {
    assert.doesNotMatch(read(file), /data-landing/, `${file}: tło rysuje się także na stronie powitalnej`);
  }
  const page = read("app/landing/landing.tsx");
  assert.match(page, /<AccountMenu withLogout=\{false\} \/>/, "ten sam przełącznik motywu i ruchu co na logowaniu");
  assert.match(page, /className="title pt-wordmark">\{PRODUCT_NAME\}/, "znak jak w nagłówku czatu");
  assert.match(page, /className=\{`btn pt-btn/);
  assert.match(page, /className="panel pt-demo"/);
  assert.match(page, /className="panel pt-tile-card"/);
  assert.doesNotMatch(page, /pt-backdrop/);
  // Wzorem jest aplikacja: ta sama nazwa co w nagłówku czatu i na logowaniu.
  assert.equal(PRODUCT_NAME, "Agent");
  assert.match(read("app/chat.tsx"), /<h1 className="title">Agent<\/h1>/);
  assert.match(read("app/login/login-form.tsx"), /<h1 className="title">Agent<\/h1>/);
});

test("animacja na stronie = prawdziwe zachowanie agenta: pytanie i odpowiedź to „Przykład 1” z instrukcji, w formacie czatu", async () => {
  const { AGENT_INSTRUCTIONS } = await import("../lib/chat-instructions.ts");
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  const example = AGENT_INSTRUCTIONS.slice(AGENT_INSTRUCTIONS.indexOf("Przykład 1"), AGENT_INSTRUCTIONS.indexOf("Przykład 2"));
  assert.ok(flat(example).includes(flat(`Klient: ${EXAMPLE_PROMPT}\n${EXAMPLE_ANSWER}`)), "ta sama odpowiedź co wzór w instrukcji agenta");
  const { parseAnswer } = await import("../lib/answer-format.ts");
  const parsed = parseAnswer(EXAMPLE_ANSWER);
  assert.equal(parsed.category, "sales");
  assert.equal(parsed.review?.needsReview, true);
  const page = read("app/landing/landing.tsx");
  assert.match(page, /parseAnswer\(EXAMPLE_ANSWER\)/, "ten sam parser co w czacie");
  assert.match(page, /className="answer-category pt-appear"/);
  assert.match(page, /className="answer-review pt-appear"/);
});
