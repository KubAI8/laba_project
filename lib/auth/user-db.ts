import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./server";
import { getAuthEnv } from "./config";
import { fetchWithTimeout } from "../supabase";

// Klient bazy działający JAKO zalogowana osoba: klucz publishable + token z jej sesji (a nie klucz secret). Dzięki temu o dostępie do
// rozmów, wiadomości i profilu decyduje baza (RLS: „tylko własne wiersze”), a nie filtr w kodzie, który można zapomnieć.
// Identyfikator użytkownika nigdzie nie jest przekazywany: kolumnę user_id wypełnia baza (domyślnie auth.uid()), a aplikacja jej nie zna.
//
// To JEDYNE miejsce, które woła getSession(), i to tylko po to, żeby przekazać token bazie. Ustalania tożsamości dotyczy wyłącznie
// lib/auth/user.ts (getClaims, z weryfikacją podpisu). Tutaj nic nie zależy od tego, kim token mówi, że jest użytkownik: weryfikuje go
// baza przy każdym zapytaniu, a sfałszowany token dostaje odmowę, nie cudze dane.
// Wołać dopiero PO sprawdzeniu sesji (requireSession albo getUser).
// Klient nie trzyma stanu i nie czyta ciasteczek, więc można go bezpiecznie używać po wysłaniu odpowiedzi (after, onEnd, odpytywanie „Stop”).
// Tokenu nie odświeża — jego ważność (zwykle godzina) jest dłuższa niż najdłuższa praca agenta. Brak sesji lub konfiguracji = null.
export async function getUserDb(): Promise<SupabaseClient | null> {
  const env = getAuthEnv();
  if (!env) return null;
  // createClient() poza try/catch z tego samego powodu co w getUser(): czytanie ciasteczek rzuca w Next sygnał „renderuj dynamicznie”.
  const supabase = await createClient();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    return createSupabaseClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` }, fetch: fetchWithTimeout },
    });
  } catch {
    return null;
  }
}
