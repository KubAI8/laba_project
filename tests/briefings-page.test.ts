import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BRIEFINGS_SHOWN, listBriefings, splitLinks } from "../lib/briefing-list.ts";

test("briefingi: od najnowszych, najwyżej 20", async () => {
  const calls: unknown[][] = [];
  const query = {
    select: (...a: unknown[]) => (calls.push(["select", ...a]), query),
    order: (...a: unknown[]) => (calls.push(["order", ...a]), query),
    limit: async (n: number) => (calls.push(["limit", n]), { data: [], error: null }),
  };
  await listBriefings({ from: () => query } as never);
  assert.equal(BRIEFINGS_SHOWN, 20);
  assert.deepEqual(calls.slice(1), [["order", "created_at", { ascending: false }], ["limit", 20]]);
});

test("briefingi: linkami stają się tylko adresy https", () => {
  assert.deepEqual(splitLinks("a https://x.pl/1?b=2\nc javascript:alert(1)"), ["a ", "https://x.pl/1?b=2", "\nc javascript:alert(1)"]);
});

test("strona /briefings: najpierw zalogowana osoba, potem klucz secret; treść nigdy jako HTML; link w menu", () => {
  const page = readFileSync("app/briefings/page.tsx", "utf8");
  const gate = page.indexOf('if (!(await getUser())) redirect("/login");');
  assert.ok(gate > 0 && gate < page.indexOf("getSupabase()"));
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/);
  // Wpis zwinięty: w <summary> czas polski, wyzwalacz i status; pełna treść dopiero po rozwinięciu.
  const summary = page.slice(page.indexOf("<summary"), page.indexOf("</summary>"));
  assert.match(summary, /formatWarsawShort\([\s\S]*briefing.trigger_type[\s\S]*briefing\.status/);
  assert.ok(page.indexOf("<details") < page.indexOf("<summary") && page.indexOf("splitLinks(briefing.content)") > page.indexOf("</summary>"));
  assert.doesNotMatch(page, /<details[^>]*\sopen/);
  assert.match(readFileSync("app/site-nav.tsx", "utf8"), /href: "\/briefings", label: "Briefingi"/);
});
