import { describe, expect, it } from "vitest";
import { shared, type SharedStore } from "@/lib/shared-cache";

// The paid source is called once per period for the whole app, however many requests or server instances ask.
function memoryStore() {
  const m = new Map<string, { v: string; until: number }>();
  let clock = 0;
  const store: SharedStore = {
    get: async (k) => { const e = m.get(k); return e && e.until > clock ? e.v : null; },
    set: async (k, v, ttl) => { m.set(k, { v, until: clock + ttl * 1000 }); },
    setNx: async (k, v, ttl) => { const e = m.get(k); if (e && e.until > clock) return false; m.set(k, { v, until: clock + ttl * 1000 }); return true; },
  };
  return { store, tick: (s: number) => { clock += s * 1000; }, now: () => clock };
}
const policy = { fresh: 300, keep: 1800 };

describe("the shared cache (lib/shared-cache.ts)", () => {
  it("asks the source once per period, however many requests ask", async () => {
    const { store, tick, now } = memoryStore();
    let calls = 0;
    const source = async () => ++calls;
    for (let i = 0; i < 50; i++) expect(await shared(store, "k", policy, source, now)).toBe(1);
    expect(calls).toBe(1);
    tick(301); tick(31); // due, and the lock from the first call has expired
    expect(await shared(store, "k", policy, source, now)).toBe(2);
    expect(calls).toBe(2);
  });

  it("when a value is due, only the request with the lock refreshes; the others serve the last value", async () => {
    const { store, tick, now } = memoryStore();
    let calls = 0;
    await shared(store, "k", policy, async () => ++calls, now);
    tick(400);
    let release!: () => void;
    const slow = new Promise<number>((ok) => { release = () => ok(++calls); });
    const first = shared(store, "k", policy, () => slow, now);
    const others = await Promise.all(Array.from({ length: 20 }, () => shared(store, "k", policy, async () => ++calls, now)));
    expect(others.every((v) => v === 1)).toBe(true);
    release();
    expect(await first).toBe(2);
    expect(calls).toBe(2);
  });

  it("a failing source never wipes a good value until it is too old to show", async () => {
    const { store, tick, now } = memoryStore();
    await shared(store, "k", policy, async () => "good", now);
    tick(400);
    expect(await shared(store, "k", policy, async () => { throw new Error("429"); }, now)).toBe("good");
    tick(2000); // past keep: the value is gone, so the error comes through and the caller's own fallback takes over
    await expect(shared(store, "k", policy, async () => { throw new Error("429"); }, now)).rejects.toThrow("429");
  });

  it("with nothing cached and someone else refreshing, it says so instead of calling the source again", async () => {
    const { store, now } = memoryStore();
    await store.setNx("k:lock", "1", 30);
    let called = false;
    await expect(shared(store, "k", policy, async () => { called = true; return 1; }, now)).rejects.toThrow("being refreshed");
    expect(called).toBe(false);
  });

  it("if the store itself fails, it still answers from the source", async () => {
    const broken: SharedStore = { get: async () => { throw new Error("down"); }, set: async () => { throw new Error("down"); }, setNx: async () => { throw new Error("down"); } };
    expect(await shared(broken, "k", policy, async () => 7)).toBe(7);
  });
});
