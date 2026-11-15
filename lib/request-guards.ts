// Co z żądania przeglądarki wolno przekazać dalej. Wszystko inne jest ignorowane albo odrzucane.

export const MAX_MESSAGE_LENGTH = 4000;

// Analiza: bierzemy wyłącznie tekst wiadomości. Pola typu send_now, role, instructions
// czy schema z przeglądarki nigdy nie są czytane.
export function readAnalyzeMessage(body: unknown): string | null {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  return trimmed === "" || trimmed.length > MAX_MESSAGE_LENGTH ? null : trimmed;
}

// Czat: historia przychodzi z przeglądarki, więc rola "system" (albo dowolna inna)
// pozwoliłaby klientowi dopisać własną instrukcję systemową. Dozwolone są tylko user/assistant.
export function hasOnlyConversationRoles(messages: unknown): boolean {
  return (
    Array.isArray(messages) &&
    messages.every((m) => m?.role === "user" || m?.role === "assistant")
  );
}
