import "server-only";
// Who is opening a page: a person, or a program that opens it again and again. A person gets prices read now. A
// repeated or automatic visit gets the same page from the saved copy (lib/shared-cache.ts, "saved"), with the time it
// was read, so opening a page many times stops costing calls. How many pages a day are free is lib/door.ts; programs that
// need fresh data have the API, with a key or paying per call (lib/x402).
import { headers } from "next/headers";
import { cache } from "react";
import { visitorKind } from "@/lib/access/door";
import { clientKey, visitorHash } from "@/lib/rate";
import type { Pace } from "@/lib/shared-cache";
import { kv, redisConfigured } from "@/lib/stores/redis";

/** Page views in ten minutes after which a visitor is read as a program. Someone comparing stocks stays well under. */
export const PAGES_PER_WINDOW = 40;
const WINDOW_SECONDS = 600;
/** How long it stays that way after the last time it went over. */
const STAYS_SECONDS = 3600;

/** A client that says it is a program (a search engine too), or doesn't say what it is. */
export const saysProgram = (userAgent: string | null) => visitorKind(userAgent) !== "person";

/** Counts this page view and says how to serve it. If the count can't be kept, the visit is served as a person's. */
export async function paceOf(h: Headers): Promise<Pace> {
  if (saysProgram(h.get("user-agent"))) return "saved";
  if (!redisConfigured()) return "live";
  const who = visitorHash(clientKey(h));
  const slot = Math.floor(Date.now() / 1000 / WINDOW_SECONDS);
  try {
    const [n, marked] = await Promise.all([kv.incr(`tadashi:pages:${who}:${slot}`, WINDOW_SECONDS + 5), kv.get(`tadashi:program:${who}`)]);
    if (n === PAGES_PER_WINDOW + 1) await kv.set(`tadashi:program:${who}`, "1", STAYS_SECONDS);
    return marked || n > PAGES_PER_WINDOW ? "saved" : "live";
  } catch {
    return "live";
  }
}

/** The pace of the page being rendered, counted once per request. */
export const visitPace = cache(async (): Promise<Pace> => paceOf(await headers()));
