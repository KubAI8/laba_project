// Treść strony powitalnej „Plan Tygodnia” (opis produktu: PRODUKT.md). Każde zdanie o możliwościach agenta ma pokrycie w kodzie —
// przy zmianie funkcji aplikacji popraw też ten plik (pilnuje tego tests/landing.test.ts):
//  - plan z listy: czat przyjmuje wklejony tekst (app/api/agent), a misja „Notatki ze spotkania” zamienia luźny tekst w listę zadań;
//  - pamięć: narzędzie zapiszProfil (to, co ktoś mówi o sobie) i notatki na prośbę (lib/notes.ts);
//  Trzeciej rzeczy z PRODUKT.md („co rano przysyła podsumowanie dnia”) tu NIE MA: aplikacja niczego nie wysyła, a odprawa
//  z /api/cron/morning to pogoda i kursy walut dla zespołu, nie podsumowanie czyjegoś dnia. Wróci, gdy taka funkcja powstanie.
// Bez wykrzykników, żargonu i obietnic bez pokrycia (PRODUKT.md).

export const PRODUCT_NAME = "Plan Tygodnia";

// To samo pytanie stoi na pierwszej karcie w pustej rozmowie (lib/starter-cards.ts).
export const EXAMPLE_PROMPT = "Mam 12 zadań i 3 wolne wieczory. Ułóż mi plan na ten tydzień.";

// Odpowiedź w animacji na górze strony: agent prosi o listę (w pytaniu jej nie ma) i mówi, jak ułoży plan. 3 wieczory × 3 zadania = 9 z 12.
export const EXAMPLE_ANSWER = [
  "Wklej wszystkie zadania jednym ciągiem i napisz, które wieczory masz wolne.",
  "Na każdy z nich wybiorę trzy najważniejsze. Pozostałe trzy zostaną na liście na kolejny tydzień.",
];

export const SIGNUP_HREF = "/login?konto=nowe";
export const LOGIN_HREF = "/login";
export const CTA_LABEL = "Zacznij za darmo";

export const META = {
  title: "Plan Tygodnia · plan na tydzień po pracy",
  description:
    "Wklejasz listę zadań i wolne wieczory, a agent pomaga ułożyć z nich plan na cały tydzień. Dla osób, które pracują na etacie i uczą się wieczorami.",
};

export const HERO = {
  eyebrow: "Dla osób, które pracują i uczą się wieczorami",
  titleStart: "Tydzień, w\u00a0którym wiesz,",
  titleAccent: "od czego zacząć.",
  lead: "Wklejasz listę zadań i wolne wieczory, a agent pomaga ułożyć z nich plan na cały tydzień.",
  note: "Konto zakładasz e-mailem albo przez Google.",
};

export const PROBLEM = {
  title: "Za dużo zadań, za mało wieczorów.",
  today:
    "Zadania leżą w notatkach, mailach i w głowie. Po pracy zostaje godzina albo dwie, a sporą część zajmuje wybieranie, czym się zająć.",
  withAgent:
    "Wklejasz wszystko naraz i razem z agentem układasz plan na wolne wieczory. Najważniejsze rzeczy są pierwsze, reszta czeka na swoją kolej.",
};

export type Feature = { id: "plan" | "pamiec"; title: string; text: string };

export const FEATURES: Feature[] = [
  {
    id: "plan",
    title: "Plan z jednej listy",
    text: "Wklej zadania jednym ciągiem, bez porządkowania. Agent pomoże ułożyć z nich plan na wolne wieczory.",
  },
  {
    id: "pamiec",
    title: "Pamięta Twoje godziny pracy",
    text: "Napisz raz, kiedy pracujesz i kiedy masz stałe zajęcia, a agent zapamięta to w Twoim profilu i weźmie pod uwagę w planie. Na prośbę zapisze też plan w notatkach.",
  },
];

export const STEPS = [
  { title: "Załóż konto", text: "E-mailem albo przez Google." },
  { title: "Kliknij przykład", text: "W pustej rozmowie czeka pytanie o plan tygodnia. Kliknięcie wstawia je do pola wiadomości." },
  { title: "Zadaj własne pytanie", text: "Wklej swoje zadania i napisz, ile masz czasu w tym tygodniu." },
];

export const AUDIENCE = [
  "Pracujesz do 17, a dwa wieczory w tygodniu masz zajęcia na studiach.",
  "Robisz kurs online i masz listę zaległych lekcji, której nie chcesz już przepisywać.",
  "W niedzielę chcesz wiedzieć, czym zająć się w poniedziałek po pracy.",
];

export type Faq = { question: string; answer: string };

// Limit na godzinę pochodzi z tej samej funkcji co w limicie (lib/rate-limit.ts), więc strona nie poda innej liczby niż serwer.
export function faq(perHour: number): Faq[] {
  return [
    {
      question: "Kto widzi moje rozmowy?",
      answer:
        "Inne osoby korzystające z aplikacji ich nie widzą: rozmowy, notatki i to, co agent o Tobie zapamiętał, są przypisane do Twojego konta. Treść wiadomości trafia do modelu AI, który pisze odpowiedź. Rozmowy usuniesz w Historii, a zapamiętane informacje w Profilu.",
    },
    {
      question: "Czy są jakieś limity?",
      answer: `Tak. Każde konto ma najwyżej ${perHour} zapytań na godzinę i dzienny limit długości rozmów, który odnawia się o północy czasu polskiego.`,
    },
    {
      question: "Czy agent coś za mnie wysyła?",
      answer:
        "Nie. Agent odpowiada w rozmowie. Zapamiętuje to, co o sobie napiszesz, i zapisuje notatki, o które poprosisz. Niczego nie wysyła w Twoim imieniu.",
    },
    {
      question: "Czy muszę coś instalować?",
      answer: "Nie. Plan Tygodnia działa w przeglądarce, na komputerze i na telefonie.",
    },
  ];
}

export const CLOSING = {
  title: "Zacznij od tego tygodnia.",
  text: "Załóż konto i wklej pierwszą listę zadań.",
};

export const FOOTER = "Plan na tydzień dla osób, które pracują na etacie i uczą się wieczorami.";
