// Ręczne nadpisania cen modeli do SZACUNKU kosztu w panelu /admin/dashboard. Zwykle ta tabela ma zostać pusta: ceny pobiera sam
// panel z OpenRouter (lib/openrouter-prices.ts), bo każdy model ma tam własną cenę. Wpis tutaj wygrywa z ceną z OpenRouter — przydaje się
// dla modelu, którego OpenRouter nie wymienia (albo gdy chcesz liczyć po umownej stawce).
// Cena to USD za MILION tokenów, osobno dla wejścia i wyjścia. Klucz to dokładnie api_usage.model.
//   "dostawca/nazwa-modelu": { inputPerMillion: 0.5, outputPerMillion: 2 },
export type ModelPrice = { inputPerMillion: number; outputPerMillion: number };

export const MODEL_PRICES: Record<string, ModelPrice> = {};
