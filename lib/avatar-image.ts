// Rozpoznanie typu zdjęcia profilowego po pierwszych bajtach pliku (a nie po nazwie ani nagłówku z przeglądarki, które łatwo podrobić).
// Przyjmujemy PNG, JPG i WebP; wszystko inne = null. Czysta funkcja.
export const AVATAR_MAX_BYTES = 1_000_000;

export function imageType(bytes: Uint8Array): { type: string; ext: string } | null {
  const starts = (...sig: number[]) => sig.every((byte, i) => bytes[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { type: "image/png", ext: "png" };
  if (starts(0xff, 0xd8, 0xff)) return { type: "image/jpeg", ext: "jpg" };
  // WebP: „RIFF” …4 bajty długości… „WEBP”
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { type: "image/webp", ext: "webp" };
  }
  return null;
}
