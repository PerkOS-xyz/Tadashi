// A pause every server instance shares. When a provider refuses (a rate limit, or a month's credits used up), the whole
// app leaves it alone for a while, and then ONE call tries again. Without this, each page and each server found out on
// its own: 12,000 refused calls to CoinGecko in ten hours (16 Dec 2026).
import type { SharedStore } from "@/lib/shared-cache";

export interface BreakerStore extends SharedStore { del(key: string): Promise<void> }

const PAUSE_SECONDS = 600;
const REMEMBER_SECONDS = 2 * 3600;

export function breaker(store: BreakerStore, name: string, pauseSeconds = PAUSE_SECONDS) {
  const paused = `tadashi:pause:${name}`;
  const down = `tadashi:down:${name}`;
  let until = 0; // what this instance already knows, to skip the read
  let trying = false;
  return {
    /** Whether a call may be made now. After a refusal, true for a single caller per pause. */
    async may(): Promise<boolean> {
      if (Date.now() < until) return false;
      try {
        if (!(await store.get(down))) return true;
        // It refused not long ago: whoever sets the next pause is the one that tries.
        if (await store.setNx(paused, "1", pauseSeconds)) return (trying = true);
        until = Date.now() + 15_000;
        return false;
      } catch {
        return true; // no shared memory: this instance's own pause still applies
      }
    },
    async refused(): Promise<void> {
      trying = false;
      until = Date.now() + pauseSeconds * 1000;
      await Promise.all([store.set(paused, "1", pauseSeconds), store.set(down, "1", REMEMBER_SECONDS)]).catch(() => {});
    },
    async answered(): Promise<void> {
      if (!trying) return;
      trying = false;
      await Promise.all([store.del(down), store.del(paused)]).catch(() => {});
    },
  };
}
