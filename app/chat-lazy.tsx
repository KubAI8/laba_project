"use client";

import type { ComponentProps } from "react";
import dynamic from "next/dynamic";
import type Chat from "./chat";

// Czat ciągnie biblioteki ai i zod (~350 KB). Podział kodu działa dopiero od komponentu klienckiego, więc czat wczytujemy tutaj:
// strona powitalna (niezalogowany) nie pobiera go wcale, a zalogowany dostaje czat jak dotąd (SSR zostaje, więc bez migotania).
const ChatLoaded = dynamic(() => import("./chat"));

export default function ChatLazy(props: ComponentProps<typeof Chat>) {
  return <ChatLoaded {...props} />;
}
