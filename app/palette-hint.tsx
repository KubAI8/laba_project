"use client";

import { openCommandPalette } from "./actions";
import { usePaletteShortcut } from "./palette-shortcut";

// Dyskretna wskazówka pod polem wpisywania: napis ze skrótem, który po kliknięciu otwiera paletę poleceń.
export default function PaletteHint() {
  const shortcut = usePaletteShortcut();
  return (
    <button type="button" className="palette-hint-link" onClick={openCommandPalette} title={`Paleta poleceń: polecenia i szukanie rozmów (skrót: ${shortcut} albo /)`}>
      <span className="palette-hint-key">{shortcut}</span> Paleta poleceń
    </button>
  );
}
