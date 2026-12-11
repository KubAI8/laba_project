// Treść strony powitalnej (opis produktu: PRODUKT.md). Wzorem jest istniejący agent: każde zdanie o jego możliwościach ma pokrycie
// w kodzie — przy zmianie funkcji aplikacji popraw też ten plik (pilnuje tego tests/landing.test.ts):
//  - szkic z bazy wiedzy: AGENT_RULES i AGENT_INSTRUCTIONS (format Kategoria / Szkic / Do sprawdzenia), narzędzie searchKnowledge, linia źródła;
//  - wyceny: narzędzie policzCene (lib/price.ts), cena i stawka VAT z bazy;
//  - Triage: /email-triage (lib/email-triage.ts, najwyżej MAX_EMAILS maili, kategoria, priorytet, szkic);
//  - dokumenty bazy dodaje administrator na stronie /upload.
// Bez wymyślonych cen produktu, opinii i liczby użytkowników.

export const PRODUCT_NAME = "Agent";

// Przykład z PRODUKT.md. Odpowiedź to „Przykład 1” z instrukcji agenta (lib/chat-instructions.ts), czyli wzór, na którym model
// się uczy — strona pokazuje to, co agent naprawdę odpowiada. Test pilnuje, że oba teksty są takie same.
export const EXAMPLE_PROMPT = "Proszę o ofertę dla 8 osób.";
export const EXAMPLE_ANSWER = `Kategoria: sales
Szkic: Dziękuję za wiadomość. Czy chodzi o osiem indywidualnych konsultacji, czy o spotkanie grupowe? Po doprecyzowaniu przekażemy sprawę pracownikowi.
Do sprawdzenia: zakres i wycena oferty dla grupy; needs_review = true.`;

export const SIGNUP_HREF = "/login?konto=nowe";
export const LOGIN_HREF = "/login";
export const CTA_LABEL = "Zacznij za darmo";

export const META = {
  title: "Agent · szkice odpowiedzi dla klientów",
  description:
    "Wklejasz wiadomość klienta, a agent przygotowuje szkic odpowiedzi na podstawie bazy wiedzy firmy: z kategorią, źródłem i listą rzeczy do sprawdzenia.",
};

export const HERO = {
  eyebrow: "Dla obsługi klienta w małej firmie",
  titleStart: "Szkic odpowiedzi dla klienta,",
  titleAccent: "gotowy do sprawdzenia.",
  lead: "Wklejasz wiadomość klienta, a agent pisze szkic na podstawie cennika i regulaminu firmy. Pokazuje źródło i to, co trzeba sprawdzić przed wysłaniem.",
  note: "Konto zakładasz e-mailem albo przez Google.",
};

export const PROBLEM = {
  title: "Każda odpowiedź to szukanie w cenniku.",
  today:
    "Klient pyta o cenę, termin albo zwrot. Szukasz w cenniku i regulaminie, liczysz VAT i piszesz od zera, a pomyłka w kwocie albo obietnica rabatu wraca jako reklamacja.",
  withAgent:
    "Wklejasz wiadomość i dostajesz szkic z kategorią, źródłem z bazy wiedzy i listą rzeczy do sprawdzenia. Kwoty liczy narzędzie, a decyzje o rabatach i zwrotach zostają u pracownika.",
};

// short: jedno krótkie zdanie do rolki (/rolka), gdzie na ekranie jest miejsce tylko na hasło.
export type Feature = { id: "szkic" | "wycena" | "triage"; title: string; text: string; short: string };

export const FEATURES: Feature[] = [
  {
    id: "szkic",
    title: "Szkic z bazy wiedzy",
    text: "Agent odpowiada tylko na podstawie dokumentów firmy i podaje źródło. Gdy czegoś w bazie nie ma, pisze to wprost i oznacza sprawę do sprawdzenia.",
    short: "Tylko z dokumentów firmy, ze źródłem.",
  },
  {
    id: "wycena",
    title: "Wyceny policzone, nie zgadnięte",
    text: "Cenę i stawkę VAT bierze z cennika, a kwoty liczy narzędziem. Gdy w cenniku nie ma stawki VAT, nie zgaduje jej i podaje tylko to, co w nim jest.",
    short: "Kwoty liczy narzędzie, nie pamięć.",
  },
  {
    id: "triage",
    title: "Do 10 maili naraz",
    text: "W Triage wklejasz maile oddzielone linią ---. Każdy dostaje kategorię, priorytet i szkic odpowiedzi.",
    short: "Kategoria, priorytet i szkic dla każdego.",
  },
];

export const STEPS = [
  { title: "Załóż konto", text: "E-mailem albo przez Google." },
  { title: "Wklej wiadomość klienta", text: "Albo kliknij jedną z kart w pustej rozmowie, na przykład pytanie o cennik." },
  { title: "Sprawdź i wyślij sam", text: "Przeczytaj punkt „Do sprawdzenia”, popraw szkic i wyślij go klientowi ze swojej skrzynki." },
];

export const AUDIENCE = [
  "Odpowiadasz klientom firmy usługowej i co chwilę zaglądasz do cennika i regulaminu.",
  "Ktoś pyta o kilka konsultacji naraz, a Ty nie chcesz liczyć VAT w pamięci.",
  "Rano w skrzynce czeka kilka maili i trzeba ustalić, który jest najpilniejszy.",
];

export type Faq = { question: string; answer: string };

// Limit na godzinę pochodzi z tej samej funkcji co w limicie (lib/rate-limit.ts), więc strona nie poda innej liczby niż serwer.
export function faq(perHour: number): Faq[] {
  return [
    {
      question: "Skąd agent bierze ceny i zasady?",
      answer:
        "Wyłącznie z bazy wiedzy firmy: cennika, regulaminu i opisu promocji, które dodaje administrator. Gdy czegoś w bazie nie ma, agent nie zgaduje, tylko oznacza sprawę do sprawdzenia przez pracownika.",
    },
    {
      question: "Czy agent wysyła odpowiedzi klientom?",
      answer:
        "Nie. Przygotowuje szkic, który czytasz, poprawiasz i wysyłasz sam. Nie rezerwuje terminów, nie potwierdza płatności i nie obiecuje zwrotów ani rabatów.",
    },
    {
      question: "Kto widzi moje rozmowy?",
      answer:
        "Inne osoby korzystające z aplikacji ich nie widzą: rozmowy, notatki i to, co agent o Tobie zapamiętał, są przypisane do Twojego konta. Treść wiadomości trafia do modelu AI, który pisze odpowiedź. Rozmowy usuniesz w Historii, a zapamiętane informacje w Profilu.",
    },
    {
      question: "Czy są jakieś limity?",
      answer: `Tak. Każde konto ma najwyżej ${perHour} zapytań na godzinę i dzienny limit długości rozmów, który odnawia się o północy czasu polskiego.`,
    },
  ];
}

export const CLOSING = {
  title: "Zacznij od jednej wiadomości.",
  text: "Załóż konto i wklej pierwszą wiadomość od klienta.",
};

export const FOOTER = "Szkice odpowiedzi dla klientów na podstawie bazy wiedzy firmy. Wysyłasz je sam.";
