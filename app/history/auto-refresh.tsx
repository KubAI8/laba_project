"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Dopóki któryś agent odpowiada w tle, lista sama się odświeża — status „pracuje…” znika, gdy odpowiedź jest gotowa.
export default function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(timer);
  }, [active, everyMs, router]);
  return null;
}
