import type { CSSProperties } from "react";

// Zmienne CSS w atrybucie style (np. opóźnienia animacji): wspólne dla strony powitalnej i rolki.
export const vars = (values: Record<string, string | number>) => values as CSSProperties;
