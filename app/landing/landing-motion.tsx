"use client";

import { useEffect } from "react";
import { motionDisabled } from "../../lib/motion";

// Wejścia sekcji przy przewijaniu. Treść jest widoczna od początku; dopiero ten kod chowa to, co jeszcze jest poniżej ekranu
// (klasa pt-reveal), i odsłania przy dojściu (pt-in). Bez JavaScriptu albo z wyłączonym ruchem nic nie jest chowane.
export default function LandingMotion() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>("[data-landing]");
    if (!page || motionDisabled()) return;
    if (!("IntersectionObserver" in window)) {
      page.querySelector(".pt-demo")?.classList.add("pt-in");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("pt-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    for (const item of page.querySelectorAll<HTMLElement>("[data-reveal]")) {
      if (item.getBoundingClientRect().top < window.innerHeight * 0.9) item.classList.add("pt-in");
      else observer.observe(item);
    }
    page.classList.add("pt-reveal");

    // Rozmowa „pisze się”, gdy karta jest na ekranie (na komputerze od razu, na telefonie po przewinięciu).
    const demo = page.querySelector<HTMLElement>(".pt-demo");
    const demoObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        demo?.classList.add("pt-in");
        demoObserver.disconnect();
      },
      { threshold: 0.35 },
    );
    if (demo) demoObserver.observe(demo);

    return () => {
      observer.disconnect();
      demoObserver.disconnect();
      page.classList.remove("pt-reveal");
    };
  }, []);

  return null;
}
