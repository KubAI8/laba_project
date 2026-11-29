"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { UIMessage } from "ai";
import { buildMarks, jumpTop, showMap, viewport, type Mark, type MapItem } from "../lib/chat-map";
import { motionDisabled } from "../lib/motion";
import { toolSteps } from "../lib/tool-labels";

type Layout = { visible: boolean; marks: Mark[]; view: { top: number; height: number } };
const HIDDEN: Layout = { visible: false, marks: [], view: { top: 0, height: 1 } };

const percent = (ratio: number): string => `${(ratio * 100).toFixed(2)}%`;

// Mapa rozmowy: pasek przy prawej krawędzi okna czatu (lib/chat-map.ts). Mierzy wiadomości w oknie (offsetTop, bo wiadomość w chwili
// pojawienia się bywa w animacji), przelicza na ułamki całej treści i przy każdym przewinięciu przesuwa ramkę widoku. To pomoc dla myszy
// (aria-hidden): ta sama treść jest dostępna zwykłym czytaniem i przewijaniem, więc znaczniki nie wchodzą w kolejność tabulatora.
export default function ChatMap({ boxRef, messages }: { boxRef: RefObject<HTMLDivElement | null>; messages: UIMessage[] }) {
  const [layout, setLayout] = useState<Layout>(HIDDEN);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const frame = useRef(0);

  // Pomiar najwyżej raz na klatkę (przewijanie i streamowana odpowiedź zmieniają układ wiele razy).
  const schedule = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = boxRef.current;
      if (!box) return;
      const byId = new Map(messagesRef.current.map((message) => [message.id, message]));
      const items: MapItem[] = [];
      for (const node of box.querySelectorAll<HTMLElement>("[data-message-id]")) {
        const message = byId.get(node.dataset.messageId ?? "");
        if (!message || (message.role !== "user" && message.role !== "assistant")) continue;
        items.push({
          id: message.id,
          role: message.role,
          top: node.offsetTop,
          height: node.offsetHeight,
          tools: message.role === "assistant" ? toolSteps(message).length : 0,
          image: message.parts.some((part) => part.type === "file"),
          text: message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" "),
        });
      }
      // Odstęp na końcu listy (przypinanie pytania u góry) nie jest rozmową — liczymy bez niego.
      const content = box.scrollHeight - (box.querySelector<HTMLElement>(".chat-spacer")?.offsetHeight ?? 0);
      setLayout(
        showMap(content, box.clientHeight, items.length)
          ? { visible: true, marks: buildMarks(items, content), view: viewport(box.scrollTop, box.clientHeight, content) }
          : HIDDEN,
      );
    });
  }, [boxRef]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(box);
    return () => {
      box.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [boxRef, schedule]);

  useEffect(schedule, [messages, schedule]);

  function jumpTo(id: string) {
    const box = boxRef.current;
    const node = box?.querySelector<HTMLElement>(`[data-message-id="${id}"]`);
    if (box && node) box.scrollTo({ top: jumpTop(node.offsetTop), behavior: motionDisabled() ? "auto" : "smooth" });
  }

  if (!layout.visible) return null;
  return (
    <div className="chat-map" aria-hidden="true">
      <div className="chat-map-view" style={{ top: percent(layout.view.top), height: percent(layout.view.height) }} />
      {layout.marks.map((mark) => (
        <button
          key={mark.id}
          type="button"
          tabIndex={-1}
          className="chat-map-mark"
          data-role={mark.role}
          data-tools={mark.tools ? "true" : undefined}
          data-image={mark.image ? "true" : undefined}
          style={{ top: percent(mark.top), height: percent(mark.height) }}
          title={mark.label}
          onClick={() => jumpTo(mark.id)}
        />
      ))}
    </div>
  );
}
