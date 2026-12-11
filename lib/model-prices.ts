// Cena modeli do SZACUNKU kosztu w panelu /admin/dashboard. To jedyne miejsce z cenami.
//
// Tabela api_usage zapisuje liczbę tokenów i nazwę modelu (kolumna model), ale nie koszt. Dlatego koszt w panelu to szacunek:
// tokeny wejściowe × cena wejścia + tokeny wyjściowe × cena wyjścia, w USD za MILION tokenów (tak podaje je OpenRouter).
// Klucz to dokładnie to, co stoi w api_usage.model (np. wartość zmiennej OPENROUTER_MODEL). Modelu, którego tu nie ma, nie wyceniamy:
// panel pokazuje wtedy „brak danych” i wypisuje, czego brakuje, a nie zero.
//
// Przykład wpisu (ceny sprawdź w OpenRouter, nie zgaduj):
//   "dostawca/nazwa-modelu": { inputPerMillion: 0.5, outputPerMillion: 2 },
export type ModelPrice = { inputPerMillion: number; outputPerMillion: number };

export const MODEL_PRICES: Record<string, ModelPrice> = {};
