"use client";

import { useEffect } from "react";

export type ZoomedImage = { url: string; downloadName: string; caption?: string };

// Powiększony obraz nad czatem. Zamyka się: ✕, klawisz Esc albo kliknięcie w tło.
export default function ImageLightbox({ image, onClose }: { image: ZoomedImage | null; onClose: () => void }) {
  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Strona pod spodem się nie przewija, gdy obraz jest otwarty.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Powiększony obraz"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10, 8, 24, 0.88)",
        backdropFilter: "blur(8px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: 16,
        zIndex: 1000,
        cursor: "zoom-out",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL, next/image tu nie pomoże */}
      <img
        src={image.url}
        alt={image.caption ?? "powiększony obraz"}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "min(92vw, 900px)", maxHeight: "78vh", objectFit: "contain", borderRadius: 8, cursor: "default" }}
      />
      {/* stopPropagation: kliknięcie w przyciski nie zamyka podglądu przez tło. */}
      <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 8, alignItems: "center", cursor: "default" }}>
        <a
          href={image.url}
          download={image.downloadName}
          className="btn"
          title="Pobierz obraz"
          style={{ textDecoration: "none" }}
        >
          ↓ Pobierz
        </a>
        <button type="button" onClick={onClose} autoFocus className="btn btn-ghost" title="Zamknij (Esc)">
          ✕ Zamknij
        </button>
      </div>
      {image.caption && (
        <div onClick={(e) => e.stopPropagation()} className="subtle" style={{ cursor: "default" }}>
          {image.caption}
        </div>
      )}
    </div>
  );
}
