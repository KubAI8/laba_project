"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { PROFILE_UPDATED_EVENT } from "../../lib/auth/display";

// Avatar: zdjęcie z konta Google albo własne zdjęcie (ma pierwszeństwo, także przed zdjęciem z Google). Własne zdjęcie przycinamy w przeglądarce
// do kwadratu 256×256 (lekki plik, środek kadru), a zapisuje je serwer (/api/profile/avatar: sesja, folder z sesji, typ po bajtach).
// Dok odświeża się od razu (PROFILE_UPDATED_EVENT).
const SIZE = 256;

async function squareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Brak canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  // WebP jest najlżejszy; przeglądarka bez WebP (zwraca PNG albo nic) dostaje PNG.
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const png = await toBlob("image/png");
  if (!png) throw new Error("Nie udało się przygotować zdjęcia");
  return png;
}

export default function AvatarPicker({
  googleAvatar,
  customAvatar,
  initial,
}: {
  googleAvatar: string | null;
  customAvatar: string | null;
  initial: string;
}) {
  const [custom, setCustom] = useState<string | null>(customAvatar);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Zdjęcie, które się nie wczyta, zamieniamy na kółko z inicjałem (nigdy pusty, zepsuty obrazek).
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const candidate = custom ?? googleAvatar;
  const shown = candidate && candidate !== brokenSrc ? candidate : null;

  function done(ok: boolean, text: string) {
    setStatus({ ok, text });
    if (ok) window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // ten sam plik można wybrać drugi raz
    if (!file || busy) return;
    if (!file.type.startsWith("image/")) return done(false, "Wybierz zdjęcie (PNG, JPG albo WebP).");
    if (file.size > 20_000_000) return done(false, "Zdjęcie jest za duże (najwyżej 20 MB przed przycięciem).");
    setBusy(true);
    setStatus(null);
    try {
      const form = new FormData();
      form.append("plik", await squareImage(file), "avatar");
      const res = await fetch("/api/profile/avatar", { method: "POST", body: form });
      if (res.status === 401) return window.location.reload();
      const data = await res.json().catch(() => null);
      if (res.ok && typeof data?.url === "string") {
        setCustom(data.url);
        done(true, "Zdjęcie ustawione");
      } else {
        done(false, typeof data?.message === "string" ? data.message : "Nie udało się wgrać zdjęcia. Spróbuj ponownie.");
      }
    } catch {
      done(false, "Nie udało się odczytać zdjęcia albo połączyć z serwerem. Spróbuj inne zdjęcie.");
    } finally {
      setBusy(false);
    }
  }

  async function removeCustom() {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      if (res.status === 401) return window.location.reload();
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setCustom(null);
        done(true, googleAvatar ? "Wrócono do zdjęcia z Google" : "Własne zdjęcie usunięte");
      } else {
        done(false, typeof data?.message === "string" ? data.message : "Nie udało się usunąć zdjęcia. Spróbuj ponownie.");
      }
    } catch {
      done(false, "Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="avatar-title">
      <h2 className="profile-section-title" id="avatar-title">
        Avatar
      </h2>
      <div className="avatar-row">
        {shown ? (
          <img
            className="avatar-big"
            src={shown}
            alt="Twój avatar"
            width={64}
            height={64}
            referrerPolicy="no-referrer"
            onError={() => setBrokenSrc(shown)}
          />
        ) : (
          <span className="avatar-big nav-avatar-initial" aria-hidden="true">
            {initial}
          </span>
        )}
        <div className="avatar-actions">
          <p className="subtle">{custom ? "Własne zdjęcie" : googleAvatar ? "Zdjęcie z konta Google" : "Inicjał — dodaj własne zdjęcie"}</p>
          <div className="password-actions">
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? "Zapisuję…" : custom ? "Zmień zdjęcie" : "Wgraj własne zdjęcie"}
            </button>
            {custom && (
              <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={removeCustom}>
                {googleAvatar ? "Wróć do zdjęcia z Google" : "Usuń własne zdjęcie"}
              </button>
            )}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={upload} />
        </div>
      </div>
      {status && (
        <p className="login-status" data-access={status.ok ? "granted" : "failed"} role="status">
          <span aria-hidden="true">{status.ok ? "✓ " : "△ "}</span>
          {status.text}
        </p>
      )}
    </section>
  );
}
