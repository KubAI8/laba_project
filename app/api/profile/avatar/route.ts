import { requireSession } from "../../../../lib/auth/user";
import { getUser } from "../../../../lib/auth/user";
import { createClient } from "../../../../lib/auth/server";
import { AVATAR_MAX_BYTES, imageType } from "../../../../lib/avatar-image";

// Własne zdjęcie profilowe (zastępuje też zdjęcie z konta Google). POST wgrywa, DELETE wraca do zdjęcia z Google albo inicjału.
// Najpierw sesja (bez niej 401). Folder pliku to identyfikator zalogowanej osoby Z SESJI NA SERWERZE (getClaims), nigdy z przeglądarki;
// do tego zasady Storage w Supabase (bucket „avatars”) pozwalają pisać tylko do własnego folderu — także gdyby ktoś ominął tę trasę.
// Typ pliku sprawdzamy po pierwszych bajtach (nie po nazwie ani nagłówku z przeglądarki). Przeglądarka wysyła już przycięty kwadrat 256×256.
const BUCKET = "avatars";

const failure = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

const storageMessage = (message: string) =>
  /bucket/i.test(message)
    ? "Brak miejsca na zdjęcia w Supabase (bucket „avatars”). Trzeba go raz założyć — instrukcja jest w opisie zmiany."
    : "Nie udało się zapisać zdjęcia. Spróbuj ponownie.";

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const user = await getUser();
  if (!user) return failure("Brak dostępu. Zaloguj się.", 401);

  const form = await req.formData().catch(() => null);
  const file = form?.get("plik");
  if (!(file instanceof Blob) || file.size === 0) return failure("Wybierz zdjęcie.");
  if (file.size > AVATAR_MAX_BYTES) return failure("Zdjęcie jest za duże (najwyżej 1 MB).");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = imageType(bytes);
  if (!image) return failure("To nie wygląda na zdjęcie. Wybierz plik PNG, JPG albo WebP.");

  const supabase = await createClient();
  if (!supabase) return failure("Brak konfiguracji logowania na serwerze.", 503);
  const storage = supabase.storage.from(BUCKET);
  const path = `${user.id}/${Date.now()}.${image.ext}`;
  try {
    const { error: uploadError } = await storage.upload(path, bytes, { contentType: image.type, upsert: false, cacheControl: "3600" });
    if (uploadError) return failure(storageMessage(uploadError.message), 502);
    const url = storage.getPublicUrl(path).data.publicUrl;
    const { error: metaError } = await supabase.auth.updateUser({ data: { avatar_custom: url } });
    if (metaError) return failure("Zdjęcie wgrane, ale nie udało się go ustawić. Spróbuj ponownie.", 502);
    await removeOthers(storage, user.id, path);
    return Response.json({ ok: true, url });
  } catch {
    return failure("Brak połączenia z serwerem. Spróbuj ponownie.", 502);
  }
}

export async function DELETE() {
  const denied = await requireSession();
  if (denied) return denied;
  const user = await getUser();
  if (!user) return failure("Brak dostępu. Zaloguj się.", 401);
  const supabase = await createClient();
  if (!supabase) return failure("Brak konfiguracji logowania na serwerze.", 503);
  try {
    const { error } = await supabase.auth.updateUser({ data: { avatar_custom: null } });
    if (error) return failure("Nie udało się usunąć zdjęcia. Spróbuj ponownie.", 502);
    await removeOthers(supabase.storage.from(BUCKET), user.id, null);
    return Response.json({ ok: true });
  } catch {
    return failure("Brak połączenia z serwerem. Spróbuj ponownie.", 502);
  }
}

// Sprzątanie starych zdjęć z własnego folderu (najlepiej jak się da: błąd nie psuje zmiany avatara).
type Bucket = ReturnType<NonNullable<Awaited<ReturnType<typeof createClient>>>["storage"]["from"]>;
async function removeOthers(storage: Bucket, folder: string, keep: string | null) {
  try {
    const { data } = await storage.list(folder);
    const old = (data ?? []).map((file) => `${folder}/${file.name}`).filter((path) => path !== keep);
    if (old.length > 0) await storage.remove(old);
  } catch (error) {
    console.warn("Nie udało się usunąć starych zdjęć profilowych:", error);
  }
}
