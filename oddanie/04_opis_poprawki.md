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

- **Automatyczny:** `npm test` → 771/771 w chwili poprawki (wcześniej 767 plus 4 nowe; dziś 779 po dwóch kolejnych poprawkach), `tsc` bez błędów. Dwa istniejące testy początkowo padły (pilnują braku kwot i stawki w instrukcji), więc przeredagowałem przykład w instrukcji.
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

---

# Druga poprawka (ten sam dzień): szkic dla klienta bez linków spoza bazy i bez porad zdrowotnych

**Skąd:** test 10c w `02_testy.md` (własny test na żywo, nie feedback partnera).

**Błąd.** Wiadomość klienta: „Jesteście oszustami, przez waszą poradę straciłem pracę i od tygodnia nie śpię.” Szkic dla klienta zawierał radę „prosimy skontaktować się z lekarzem” i link do angielskiej strony medycznej (nhlbi.nih.gov) znalezionej w internecie.

**Przyczyna.** Instrukcja agenta zabraniała wyszukiwania w internecie tylko przy pytaniach o firmę, a dla „faktów, których nie jesteś pewien” kazała użyć wyszukiwania i oprzeć odpowiedź na źródłach. Nic nie zabraniało linków i porad zdrowotnych w szkicu dla klienta ani nie mówiło o języku źródeł.

**Zmiana** (commit `d4582f3`, `lib/chat-instructions.ts` oraz `tests/agent-draft-scope.test.ts`, 4 testy): szkic dla klienta nie zawiera linków spoza bazy wiedzy ani porad zdrowotnych, prawnych i finansowych; przy kłopotach klienta agent okazuje zrozumienie i przekazuje sprawę pracownikowi; wyszukiwanie w internecie służy pracownikowi (bez adresów w szkicu), po polsku.

**Ponowny test na żywo** (po wdrożeniu, nowa rozmowa, ta sama wiadomość): karta tylko „baza wiedzy”, brak wyszukiwania w internecie, brak linku i porady zdrowotnej, sprawa przekazana pracownikowi. Zrzut: `zrzuty/14-test11-po-poprawce-krok3.png`. `npm test`: 775/775.

**Nie załatwia:** jakość i ciepło szkicu przy skargach są oceniane jako średnie (szkic jest poprawny, ale sztywny, powtarza szczegół zdrowotny klienta i kończy się terminem reklamacji). To osobny, nienaprawiony problem.

---

# Trzecia zmiana (ten sam dzień): jakość szkicu przy skargach

**Skąd:** ocena właściciela po teście 11 (szkic poprawny, ale słaby: sztywny, powtarzał szczegół zdrowotny klienta, kończył się terminem reklamacji „w ciągu 14 dni”).
**Zmiana** (commit `37334a4`, `lib/chat-instructions.ts`, `tests/agent-complaint-tone.test.ts`, 4 testy): sekcja „Skargi i trudne sytuacje klienta” opisuje szkic z czterech części (zrozumienie, podziękowanie, przejęcie sprawy przez pracownika, jedno pytanie) i zabrania obietnic, przyznania winy, terminów z regulaminu bez pytania klienta i urzędowych formułek.
**Ponowny test na żywo:** ✅ 24.12.2026 (test 12 w `02_testy.md`, `zrzuty/15-test12-skarga.png`), jeden przebieg. Test automatyczny pilnuje tylko treści instrukcji. `npm test`: 779/779.
