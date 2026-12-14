import { ImageResponse } from "next/og";
import { BrandMark } from "../lib/brand-art";

// Ikona aplikacji (karta przeglądarki i manifest): znak „◉” marki w trzech rozmiarach. Rysowana kodem, więc bez plików graficznych.
// Adresy: /icon/karta (32 px), /icon/192 i /icon/512 (do manifestu).
export function generateImageMetadata() {
  return [
    { id: "karta", size: { width: 32, height: 32 }, contentType: "image/png" },
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = { karta: 32, "192": 192, "512": 512 }[String(await id)] ?? 32;
  return new ImageResponse(<BrandMark size={size} />, { width: size, height: size });
}
