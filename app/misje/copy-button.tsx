"use client";

import { useState } from "react";

export default function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <p>
      <button type="button" onClick={copy} className="btn btn-ghost btn-small">
        Kopiuj jako tekst
      </button>
      <span className="subtle" role="status" style={{ marginLeft: 8 }}>
        {copied === "ok" ? "Skopiowano" : copied === "failed" ? "Nie udało się skopiować — zaznacz tekst ręcznie." : ""}
      </span>
    </p>
  );
}
