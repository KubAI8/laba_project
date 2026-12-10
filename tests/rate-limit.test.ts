// Limit wywołań na osobę: licznik w api_usage, odmowa ponad próg i przy awarii, wywołanie w każdym płatnym miejscu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMIT_UNAVAILABLE_MESSAGE, consumeQuota, rateLimitPerHour } from "../lib/rate-limit.ts";
import { createImageTool } from "../lib/image-tool.ts";

type Row = { id: number; created_at: string; user_id: string; [key: string]: unknown };
const NOW = Date.parse("2026-12-10T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

// Udawana tabela api_usage: tylko to, czego używa licznik.
function fakeUsage(rows: Row[] = [], broken = false) {
  let nextId = 1000;
  const db = {
    from: () => ({
      insert: (values: object) => ({
        select: () => ({
          single: async () => {
            if (broken) return { data: null, error: { message: "baza padła" } };
            const row = { ...values, id: nextId++, created_at: new Date(NOW).toISOString() } as Row;
            rows.push(row);
            return { data: { id: row.id }, error: null };
          },
        }),
      }),
      select: () => ({
        eq: (_column: string, user: string) => ({
          gte: (_c: string, since: string) => ({
            order: () => ({
              limit: async (count: number) => {
                const found = rows.filter((r) => r.user_id === user && r.created_at >= since).sort((a, b) => a.created_at.localeCompare(b.created_at));
                return { data: found.slice(0, count), count: found.length, error: null };
              },
            }),
          }),
        }),
      }),
      delete: () => ({
        eq: async (_column: string, id: number) => {
          rows.splice(rows.findIndex((r) => r.id === id), 1);
          return { error: null };
        },
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, rows };
}

const me = { id: "u1", email: "ja@firma.pl" };
const row = (id: number, user: string, minutes: number): Row => ({ id, user_id: user, created_at: ago(minutes) });

test("próg: domyślnie 50, ze zmiennej gdy to dodatnia liczba całkowita", () => {
  assert.equal(rateLimitPerHour(undefined), 50);
  assert.equal(rateLimitPerHour(""), 50);
  assert.equal(rateLimitPerHour("3"), 3);
  for (const bad of ["0", "-1", "2.5", "dużo"]) assert.equal(rateLimitPerHour(bad), 50, bad);
});

test("w granicach limitu: jeden nowy wiersz z osobą, miejscem i zerowymi tokenami", async () => {
  const { db, rows } = fakeUsage();
  assert.deepEqual(await consumeQuota(db, me, "/api/agent", "model-x", 2, NOW), { ok: true });
  assert.equal(rows.length, 1);
  const { id: _id, created_at: _at, ...saved } = rows[0];
  assert.deepEqual(saved, { user_id: "u1", user_email: "ja@firma.pl", endpoint: "/api/agent", model: "model-x", input_tokens: 0, output_tokens: 0 });
});

test("ponad limit: 429 z minutami do zwolnienia miejsca, bez nowego wiersza; cudze i starsze niż godzina się nie liczą", async () => {
  const { db, rows } = fakeUsage([row(1, "u1", 50), row(2, "u1", 10), row(3, "u1", 90), row(4, "inny", 1)]);
  const refused = await consumeQuota(db, me, "/api/image", undefined, 2, NOW);
  assert.deepEqual(refused, {
    ok: false,
    status: 429,
    message: "Limit 2 wywołań na godzinę jest wykorzystany. Spróbuj ponownie za 10 min.",
    retryAfterSeconds: 600,
  });
  assert.equal(rows.length, 4);
  assert.equal((await consumeQuota(db, me, "/api/image", undefined, 3, NOW)).ok, true);
});

test("zapytania wysłane naraz nie przechodzą ponad limit", async () => {
  const { db, rows } = fakeUsage();
  const results = await Promise.all(Array.from({ length: 10 }, () => consumeQuota(db, me, "/api/agent", undefined, 3, NOW)));
  assert.ok(results.filter((r) => r.ok).length <= 3);
  assert.ok(rows.length <= 3);
});

test("awaria licznika albo brak bazy = odmowa, nie przepuszczamy", async () => {
  for (const quota of [await consumeQuota(null, me, "x", undefined, 5, NOW), await consumeQuota(fakeUsage([], true).db, me, "x", undefined, 5, NOW)]) {
    assert.deepEqual(quota, { ok: false, status: 503, message: LIMIT_UNAVAILABLE_MESSAGE });
  }
});

test("narzędzie obrazów ponad limit nie woła modelu i przekazuje komunikat", async () => {
  const model = { specificationVersion: "v4", doGenerate: () => assert.fail("model nie może być wywołany") } as never;
  const tool = createImageTool(model, undefined, undefined, async () => ({ ok: false, status: 429, message: "Limit wykorzystany." }));
  assert.deepEqual(await (tool.execute as (i: unknown, o: unknown) => Promise<unknown>)({ temat: "kot" }, {}), { blad: "Limit wykorzystany." });
});

async function routes(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await routes(path)));
    else if (entry.name === "route.ts") out.push(path);
  }
  return out;
}

test("każdy endpoint z modelem albo płatną usługą sprawdza limit zaraz po logowaniu; automat (cron, webhook) nie", async () => {
  const limited: string[] = [];
  for (const file of await routes(join("app", "api"))) {
    const source = await readFile(file, "utf8");
    const paid = /createOpenRouter\(|getEmbeddingModel\(|getQueryEmbedder\(/.test(source);
    const automation = /requireBearerSecret/.test(source);
    if (automation) assert.doesNotMatch(source, /checkRateLimit|consumeQuota/, file);
    if (!paid || automation) continue;
    limited.push(file);
    assert.match(source, /if \(denied\) return denied;\n  const limited = await checkRateLimit\("\/api\/[^"]+", [^)]+\);\n  if \(limited\) return limited;\n/, file);
  }
  assert.equal(limited.length, 10, limited.join(", "));
});
