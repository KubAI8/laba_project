# 04. Opis poprawki

**Skąd się wziął błąd:** znalazłem go sam w testach na żywo (15.12.2026), a nie w feedbacku partnera. Partnera nie mam: [DO UZUPEŁNIENIA: jeśli przed oddaniem dostanę uwagi od osoby testującej, wpiszę je w kartę feedbacku. Ta poprawka zostaje opisana jako własna].

## Błąd

Agent pominął kwotę **netto** i VAT, mimo że klient o nie prosił, a baza wiedzy je zawiera. W „Do weryfikacji” pisał: „Baza podaje również kwotę netto, ale nie podaje stawki VAT”.

## Jak go odtworzyć (przed poprawką)

Konto zalogowane na https://agentnova.pl, nowa rozmowa, wiadomość:

```
Klient pisze: Ile trwa konsultacja i ile kosztuje jedna, netto i brutto? Proszę o szkic odpowiedzi.
```

Wynik przed: „… trwa 45 minut i kosztuje 150 zł brutto. Mamy też kod NOVA10 …” oraz „Baza podaje również kwotę netto, ale nie podaje stawki VAT”. Netto brak. Podobnie w pytaniu o 6 konsultacji (900 zł brutto bez rozbicia).

## Przyczyna

W bazie cennik jest podzielony na fragmenty. Stawka „z VAT 23%” jest we fragmencie ogólnym (10/0), a „150 zł brutto (121,95 zł netto + 28,05 zł VAT)” we fragmencie z ceną (10/1), już bez słowa „23%”. Wyszukiwanie zwracało fragmenty z ceną, a nie ogólny. Instrukcja agenta (`lib/chat-instructions.ts`, sekcja „Wycena”) mówiła: gdy w bazie nie ma stawki VAT, nie podawaj drugiej formy (netto albo brutto). Agent uznał więc, że stawki nie ma, i **pominął netto, które było w bazie**. Dane były poprawne, błąd był w regule.

## Zmiana

Commit `5e1251e`, plik `lib/chat-instructions.ts` (3 linie) i nowy `tests/agent-vat-source.test.ts` (4 testy):

- stawkę VAT można wziąć z każdego miejsca w bazie, także z ogólnego zdania o cenach albo wynikającą z kwot netto i VAT przy cenie,
- gdy fragment ceny sam podaje netto i VAT, agent przepisuje je z bazy i podaje klientowi netto i brutto,
- zakaz zgadywania zostaje: bez stawki w bazie agent dalej pisze, że jej brakuje (pilnuje tego test `tests/landing.test.ts`).

W instrukcji nie ma kwot ani stawek firmy (pilnują tego istniejące testy), tylko znaczniki `[stawka]` i `[kwota]`.

## Ponowny test

- **Automatyczny:** `npm test` → 771/771 (wcześniej 767 plus 4 nowe), `tsc` bez błędów. Dwa istniejące testy początkowo padły (pilnują braku kwot i stawki w instrukcji), więc przeredagowałem przykład w instrukcji.
- **Na żywo po wdrożeniu**, ten sam prompt, nowa rozmowa:
  - „… trwa 45 minut i kosztuje 150 zł brutto (121,95 zł netto + 28,05 zł VAT)” bez komunikatu o braku stawki,
  - dla 6 konsultacji: „900 zł brutto (731,71 zł netto + 168,29 zł VAT)”.

| | Przed | Po |
|---|---|---|
| 1 konsultacja, netto i brutto | tylko 150 zł brutto, „baza nie podaje stawki VAT” | 150 zł brutto = 121,95 zł netto + 28,05 zł VAT |
| 6 konsultacji | 900 zł brutto bez rozbicia | 900 zł brutto = 731,71 zł netto + 168,29 zł VAT |

## Wdrożenie

Push na `main` w `KubAI8/laba_project` (`a132142..5e1251e`); Vercel zgłosił wdrożenie jako `success` (status commita w GitHub); test na żywo został wykonany na https://agentnova.pl po wdrożeniu.

## Czego ta poprawka nie obejmuje

Model nie zawsze reaguje identycznie, więc jeden udany test na żywo nie jest gwarancją; test automatyczny pilnuje tylko treści instrukcji, nie zachowania modelu. Persona z pamięci nadal nie jest widoczna w szkicu dla klienta (osobny, nienaprawiony problem).
