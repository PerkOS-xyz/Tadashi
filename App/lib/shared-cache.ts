// A cache every server instance shares (Redis), so a paid data source is called once per period for the whole app,
// however many browsers or server instances there are. When a value is due, exactly one request (the one that takes
// the lock) asks the source again; every other request keeps serving the last good value meanwhile. A source that
// fails never wipes a good value: it stays until it is too old to show. Pure logic over an injected store.

export interface SharedStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>;
}

/** fresh: seconds a value is served without asking the source. keep: seconds a value may still be served while due. */
export interface Policy { fresh: number; keep: number }

interface Entry<T> { at: number; data: T }

const LOCK_SECONDS = 30;

export async function shared<T>(store: SharedStore, key: string, policy: Policy, fetcher: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  let entry: Entry<T> | null = null;
  try {
    const raw = await store.get(key);
    entry = raw ? (JSON.parse(raw) as Entry<T>) : null;
  } catch {
    entry = null; // the store not answering is not a reason to stop: ask the source below
  }
  const age = entry ? (now() - entry.at) / 1000 : Infinity;
  if (entry && age < policy.fresh) return entry.data;

  // Due or missing: one request refreshes, the rest serve what there is.
  const mine = await store.setNx(`${key}:lock`, "1", LOCK_SECONDS).catch(() => true);
  if (!mine) {
    if (entry && age < policy.keep) return entry.data;
    throw new Error(`shared cache: ${key} is being refreshed`);
  }
  try {
    const data = await fetcher();
    await store.set(key, JSON.stringify({ at: now(), data } satisfies Entry<T>), Math.max(policy.keep, policy.fresh)).catch(() => {});
    return data;
  } catch (err) {
    if (entry && age < policy.keep) return entry.data;
    throw err;
  }
}
