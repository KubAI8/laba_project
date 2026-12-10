import { takeQuota } from "../rate-limit";
import { getSupabase } from "../supabase";
import type { UsageTracker } from "../usage";
import { getUser } from "./user";

// Bramka limitu dla endpointów: wołana zaraz po requireSession. null = można działać, inaczej gotowa odpowiedź 429 albo 503.
// Ciało ma oba pola (message i error), tak jak odmowa bez sesji.
export async function checkRateLimit(endpoint: string, model: string | undefined, usage: UsageTracker): Promise<Response | null> {
  const quota = await takeQuota(getSupabase(), await getUser(), endpoint, model, usage);
  if (quota.ok === true) return null;
  return Response.json(
    { ok: false, error: quota.message, message: quota.message },
    { status: quota.status, headers: quota.retryAfterSeconds ? { "Retry-After": String(quota.retryAfterSeconds) } : {} },
  );
}
