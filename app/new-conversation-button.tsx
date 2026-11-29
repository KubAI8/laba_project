"use client";

import { useRouter } from "next/navigation";
import { newConversationHref } from "./actions";

// Nowa rozmowa = przejście pod nowy identyfikator: czat montuje się od nowa, a stara rozmowa zostaje w bazie.
// Odpowiedź, która jeszcze się pisze, serwer dokończy sam (praca w tle) i zobaczysz ją w „Historii”.
export default function NewConversationButton({ className = "btn" }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push(newConversationHref())}
      className={className}
      title="Zacznij pustą rozmowę (poprzednia zostaje zapisana)"
    >
      <span className="sigil" aria-hidden="true">+</span> Nowa rozmowa
    </button>
  );
}
