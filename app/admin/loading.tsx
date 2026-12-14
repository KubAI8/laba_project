// Panel wczytuje dane z kilku źródeł (konta, tokeny, ceny modeli), więc chwilę to trwa: pokazujemy, że coś się dzieje.
export default function AdminLoading() {
  return (
    <main className="app admin">
      <div className="panel state-box" role="status" aria-live="polite">
        <p className="login-status" data-access="granted">
          Wczytuję dane panelu…
        </p>
        <p className="profile-hint">To może potrwać kilka sekund.</p>
      </div>
    </main>
  );
}
