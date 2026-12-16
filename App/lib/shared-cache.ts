// A cache every server instance shares (Redis), so a data source is called once per period for the whole app,
// however many browsers or server instances there are. When a value is due, exactly one request (the one that takes
// the lock) asks the source again; every other request keeps serving the last good value meanwhile. A source that
// fails never wipes a good value: it stays until it is too old to show. Pure logic over an injected store.

export interface SharedStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>;
}

/**
 * Who is asking. "live": a person's visit. "saved": a repeated or automatic visit (lib/visitor.ts), which reads the
 * saved copy for as long as the policy lets it, so opening a page a thousand times doesn't make a thousand calls.
 */
export type Pace = "live" | "saved";

export interface Policy {
  /** Seconds a value is served without asking the source. */
  fresh: number;
  /** Seconds a value may still be served while due. */
  keep: number;
  /** Seconds a "saved" visit is served the same copy. Default: the same as anyone. */
  saved?: number;
  /** With nothing to show and someone else asking, how long to wait for their answer (ms). Default: not at all. */
  waitMs?: number;
  /** Seconds before a source that just failed is asked again for this key. */
  retry?: number;
}

interface Entry<T> { at: number; data: T }

/** Thrown by a fetcher that chose not to ask the source (its ration ran out): the next request may try right away. */
export class NotNow extends Error {}

const LOCK_SECONDS = 30;
const FAILED = "failed";
const lastsFor = (p: Policy) => Math.max(p.keep, p.fresh, p.saved ? p.saved + p.keep : 0);

// What this server instance last saw, used only when the store itself doesn't answer: without it, a Redis outage
// would send every visit straight to the sources.
const memory = new WeakMap<SharedStore, Map<string, Entry<unknown>>>();
const asking = new WeakMap<SharedStore, Map<string, Promise<unknown>>>();
const of = <V>(w: WeakMap<SharedStore, Map<string, V>>, s: SharedStore) => { let m = w.get(s); if (!m) w.set(s, (m = new Map())); return m; };
function remember(store: SharedStore, key: string, e: Entry<unknown>) {
  const m = of(memory, store);
  if (m.size > 500) m.clear();
  m.set(key, e);
}

async function withoutStore<T>(store: SharedStore, key: string, policy: Policy, fetcher: () => Promise<T>, now: () => number): Promise<T> {
  const entry = of(memory, store).get(key) as Entry<T> | undefined;
  const age = entry ? (now() - entry.at) / 1000 : Infinity;
  if (entry && age < policy.fresh) return entry.data;
  const busy = of(asking, store);
  const going = busy.get(key) as Promise<T> | undefined;
  if (going) return going;
  const ask = fetcher().then(
    (data) => { remember(store, key, { at: now(), data }); return data; },
    (err) => { if (entry && age < policy.keep) return entry.data; throw err; },
  ).finally(() => busy.delete(key));
  busy.set(key, ask);
  return ask;
}

/** Puts a value in the shared cache without being asked: a cron that just read it keeps visits from having to. */
export async function putShared<T>(store: SharedStore, key: string, policy: Policy, data: T, now: () => number = Date.now): Promise<void> {
  await store.set(key, JSON.stringify({ at: now(), data } satisfies Entry<T>), lastsFor(policy)).catch(() => {});
}

export async function shared<T>(store: SharedStore, key: string, policy: Policy, fetcher: () => Promise<T>, now: () => number = Date.now, pace: Pace = "live"): Promise<T> {
  const fresh = pace === "saved" ? Math.max(policy.fresh, policy.saved ?? 0) : policy.fresh;
  const keep = pace === "saved" ? Math.max(policy.keep, (policy.saved ?? 0) + policy.keep) : policy.keep;
  const read = async (): Promise<Entry<T> | null> => {
    const raw = await store.get(key);
    return raw ? (JSON.parse(raw) as Entry<T>) : null;
  };
  const ageOf = (e: Entry<T> | null) => (e ? (now() - e.at) / 1000 : Infinity);

  let entry: Entry<T> | null;
  try {
    entry = await read();
  } catch {
    return withoutStore(store, key, policy, fetcher, now);
  }
  if (entry) remember(store, key, entry);
  const age = ageOf(entry);
  if (entry && age < fresh) return entry.data;

  // Due or missing: one request refreshes, the rest serve what there is.
  const lock = `${key}:lock`;
  const mine = await store.setNx(lock, "1", LOCK_SECONDS).catch(() => true);
  if (!mine) {
    if (entry && age < keep) return entry.data;
    for (const until = Date.now() + (policy.waitMs ?? 0); Date.now() < until; ) {
      await new Promise((ok) => setTimeout(ok, 250));
      const [e, l] = await Promise.all([read().catch(() => null), store.get(lock).catch(() => null)]);
      if (e && ageOf(e) < keep) return e.data;
      if (l === FAILED) break;
    }
    throw new Error(`shared cache: ${key} is being refreshed`);
  }
  try {
    const data = await fetcher();
    const e: Entry<T> = { at: now(), data };
    remember(store, key, e);
    await store.set(key, JSON.stringify(e), lastsFor(policy)).catch(() => {});
    return data;
  } catch (err) {
    // Whoever is waiting stops waiting, and nobody asks again until the lock runs out.
    await store.set(lock, FAILED, err instanceof NotNow ? 1 : (policy.retry ?? LOCK_SECONDS)).catch(() => {});
    if (entry && age < keep) return entry.data;
    throw err;
  }
}
