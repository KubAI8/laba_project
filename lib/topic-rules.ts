// Dwie reguły dopasowane do tematu agenta (obsługa klientów firmy z konsultacjami, bez dostępu do płatności):
// 1. wejście: nie przyjmujemy numeru karty płatniczej,
// 2. wyjście: agent nigdy nie wypisuje numeru konta bankowego (mógłby go zmyślić albo ktoś mógłby mu go podsunąć).

export const CARD_MESSAGE =
  "Nie podawaj tu numeru karty płatniczej — nie obsługuję płatności i takich danych nie przyjmuję. Usuń numer i napisz jeszcze raz.";

// Bez znaków niewidocznych, a każda odmiana spacji to zwykła spacja.
const clean = (text: string) => text.replace(/\p{Cf}/gu, "").replace(/\p{Zs}/gu, " ");

// 13–19 cyfr w układzie karty. Nie liczy się kawałek dłuższego numeru ani identyfikatora w linku (litery lub myślnik obok).
const CARD = /(?<![\w-])(?<!\d )(?:\d{4}[ -]?\d{6}[ -]?\d{5}|(?:\d{4}[ -]?){3}\d{1,7})(?!\w|-\w)/g;

// Suma kontrolna Luhna, którą ma każdy prawdziwy numer karty — przypadkowe ciągi cyfr zwykle jej nie mają.
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const n = Number(digits[digits.length - 1 - i]) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  }
  return sum % 10 === 0;
}

export const hasCardNumber = (text: string) => (clean(text).match(CARD) ?? []).some((found) => luhn(found.replace(/\D/g, "")));

// Polski numer konta (26 cyfr) albo IBAN z literami kraju.
const BANK_ACCOUNT = /(?<![\w-])(?:\d{2}(?:[ -]?\d{4}){6}|[A-Z]{2} ?\d{2}(?:[ -]?\d{4}){3,7}(?:[ -]?\d{1,3})?)(?!\w|-\w)/;

export const hasBankAccount = (text: string) => BANK_ACCOUNT.test(clean(text));
