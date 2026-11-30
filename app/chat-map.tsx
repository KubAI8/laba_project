"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { UIMessage } from "ai";
import { ALL_MESSAGES_SELECTOR, buildMarks, jumpTop, markLabel, messageSelector, sameMarks, showMap, viewport, type MapItem, type Mark } from "../lib/chat-map";
import { motionDisabled } from "../lib/motion";
import { toolSteps } from "../lib/tool-labels";

type View = { top: number; height: number };

const percent = (ratio: number): string => `${(ratio * 100).toFixed(2)}%`;

// Mapa rozmowy: pasek przy prawej krawędzi okna czatu (lib/chat-map.ts). Pomiar jest dwustopniowy: CIĘŻKI (znaczniki: pozycje, wysokości,
// podpowiedzi) tylko przy zmianie wiadomości lub rozmiaru okna, a LEKKI (ramka widoku) przy każdym przewinięciu — wtedy czyta się tylko
// scrollTop i clientHeight, a znaczniki się nie renderują od nowa. Wiadomości mierzymy przez offsetTop (w chwili pojawienia się bywają w
// animacji), a odstęp na końcu listy (przypinanie pytania) dostajemy jako ref, żeby liczyć treść bez niego. To pomoc dla myszy
// (aria-hidden): ta sama treść jest dostępna zwykłym czytaniem i przewijaniem, więc znaczniki nie wchodzą w kolejność tabulatora.
export default function ChatMap({
  boxRef,
  spacerRef,
  messages,
}: {
  boxRef: RefObject<HTMLDivElement | null>;
  spacerRef: RefObject<HTMLDivElement | null>;
  messages: UIMessage[];
}) {
  const [marks, setMarks] = useState<Mark[] | null>(null); // null = mapa niewidoczna (krótka rozmowa albo ukryta zakładka)
  const [view, setView] = useState<View>({ top: 0, height: 1 });
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const contentRef = useRef(0); // wysokość treści bez odstępu z ostatniego ciężkiego pomiaru
  const labels = useRef(new Map<string, { length: number; image: boolean; label: string }>()); // pamięć podręczna podpowiedzi
  const heavyFrame = useRef(0);
  const lightFrame = useRef(0);

  const measureView = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const next = viewport(box.scrollTop, box.clientHeight, contentRef.current);
    setView((prev) => (prev.top === next.top && prev.height === next.height ? prev : next));
  }, [boxRef]);

  // Podpowiedź liczymy ponownie tylko, gdy zmieniła się treść wiadomości (długość) — to zwykle tylko ta, która się właśnie pisze.
  const labelFor = useCallback((message: UIMessage, role: "user" | "assistant"): string => {
    const text = message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" ");
    const image = message.parts.some((part) => part.type === "file");
    const cached = labels.current.get(message.id);
    if (cached && cached.length === text.length && cached.image === image) return cached.label;
    const label = markLabel(role, text, image);
    labels.current.set(message.id, { length: text.length, image, label });
    return label;
  }, []);

  const measureAll = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const byId = new Map(messagesRef.current.map((message) => [message.id, message]));
    const items: MapItem[] = [];
    for (const node of box.querySelectorAll<HTMLElement>(ALL_MESSAGES_SELECTOR)) {
      const message = byId.get(node.dataset.messageId ?? "");
      if (!message || (message.role !== "user" && message.role !== "assistant")) continue;
      items.push({
        id: message.id,
        role: message.role,
        top: node.offsetTop,
        height: node.offsetHeight,
        tools: message.role === "assistant" ? toolSteps(message).length : 0,
        image: message.parts.some((part) => part.type === "file"),
        label: labelFor(message, message.role),
      });
    }
    const content = box.scrollHeight - (spacerRef.current?.offsetHeight ?? 0);
    contentRef.current = content;
    if (showMap(content, box.clientHeight, items.length)) {
      const next = buildMarks(items, content);
      setMarks((prev) => (prev && sameMarks(prev, next) ? prev : next));
    } else {
      setMarks(null);
    }
    measureView();
  }, [boxRef, spacerRef, labelFor, measureView]);

  // Pomiary najwyżej raz na klatkę: przewijanie i streamowana odpowiedź zmieniają układ wiele razy na sekundę.
  const scheduleAll = useCallback(() => {
    cancelAnimationFrame(heavyFrame.current);
    heavyFrame.current = requestAnimationFrame(measureAll);
  }, [measureAll]);
  const scheduleView = useCallback(() => {
    cancelAnimationFrame(lightFrame.current);
    lightFrame.current = requestAnimationFrame(measureView);
  }, [measureView]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.addEventListener("scroll", scheduleView, { passive: true });
    window.addEventListener("resize", scheduleAll);
    const observer = new ResizeObserver(scheduleAll);
    observer.observe(box);
    return () => {
      box.removeEventListener("scroll", scheduleView);
      window.removeEventListener("resize", scheduleAll);
      observer.disconnect();
      cancelAnimationFrame(heavyFrame.current);
      cancelAnimationFrame(lightFrame.current);
    };
  }, [boxRef, scheduleAll, scheduleView]);

  useEffect(() => {
    scheduleAll();
  }, [messages, scheduleAll]);

  function jumpTo(id: string) {
    const box = boxRef.current;
    const node = box?.querySelector<HTMLElement>(messageSelector(id));
    if (box && node) box.scrollTo({ top: jumpTop(node.offsetTop), behavior: motionDisabled() ? "auto" : "smooth" });
  }

  if (!marks) return null;
  return (
    <div className="chat-map" aria-hidden="true">
      <div className="chat-map-view" style={{ top: percent(view.top), height: percent(view.height) }} />
      {marks.map((mark) => (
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
