import "server-only";
// Where the watch keeps its readings and the changes it saw: Redis (the same store as receipts and API keys).
import { controlsFresh } from "@/lib/adapters/solana-rpc";
import { filterChanges, runWatch, type MintChange, type MintState, type WatchStore } from "@/lib/mint-watch";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { kv } from "@/lib/stores/redis";

const STATE = (mint: string) => `tadashi:mintstate:${mint}`;
const CHANGES = "tadashi:mintchanges";
const SINCE = "tadashi:mintwatch:since";
const LAST = "tadashi:mintwatch:last";

export const redisWatchStore: WatchStore = {
  async getState(mint) {
    const raw = await kv.get(STATE(mint));
    try { return raw ? (JSON.parse(raw).state as MintState) : null; } catch { return null; }
  },
  async setState(mint, state, at) { await kv.setForever(STATE(mint), JSON.stringify({ at, state })); },
  async addChange(c) { await kv.push(CHANGES, JSON.stringify(c)); },
  async markSince(at) {
    await kv.setNxForever(SINCE, at);
    await kv.setForever(LAST, at);
  },
};

export const watchedTokens = () =>
  SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => ({ mint: v.mint, ticker: s.ticker, symbol: v.symbol, issuer: v.issuer })));

export const runMintWatch = (now: Date) => runWatch(watchedTokens(), controlsFresh, redisWatchStore, now);

/** Since when Tadashi has been watching, and its last pass. */
export async function watchInfo() {
  const [since, last] = await Promise.all([kv.get(SINCE), kv.get(LAST)]);
  return { since, last };
}

export async function readChanges(o: { since?: Date | null; mints?: Set<string> | null; limit?: number } = {}): Promise<MintChange[]> {
  return filterChanges(await kv.range(CHANGES), o);
}
