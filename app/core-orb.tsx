// Rdzeń: dekoracyjna kula za całą aplikacją (style w app/nexus.css, sekcja „Rdzeń”). Komponent serwerowy bez stanu — kolor i rytm
// bierze z atrybutów data-phase / data-agent na <html>, które ustawia czat. Stan agenta czytelnie podaje pigułka z tekstem.
export default function CoreOrb() {
  return (
    <div className="core" aria-hidden="true">
      <div className="core-halo" />
      <div className="core-body" />
      <div className="core-ring" />
      <div className="core-ping" />
    </div>
  );
}
