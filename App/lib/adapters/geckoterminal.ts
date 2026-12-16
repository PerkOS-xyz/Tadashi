import "server-only";
// GeckoTerminal (CoinGecko's on-chain API, free, no key): price history of a stock token from its deepest Solana pool.
// The free tier allows only a few calls a minute, so pages never call it: the charts cron (lib/chart-store.ts) does,
// one call at a time, and keeps the result in Redis for every visitor.

import { tally } from "@/lib/meter";

const BASE = "https://api.geckoterminal.com/api/v2/networks/solana";

export class RateLimited extends Error {}

async function gt<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { headers: { accept: "application/json" }, cache: "no-store" });
  await tally("geckoterminal", path.startsWith("pools/") ? "ohlcv" : "pools", res.status);
  if (res.status === 429) throw new RateLimited("GeckoTerminal 429");
  if (!res.ok) throw new Error(`GeckoTerminal ${res.status} on ${path.split("?")[0]}`);
  return res.json() as Promise<T>;
}

interface Ref { id: string }
interface PoolsResponse {
  included?: { id: string; type: string; attributes: { address: string; reserve_in_usd?: string | null }; relationships?: { base_token?: { data: Ref }; quote_token?: { data: Ref } } }[];
}

/** The deepest pool that trades any of these mints, and which of the mints it trades. One call for up to 30 mints. */
export async function deepestPool(mints: string[]): Promise<{ pool: string; mint: string } | null> {
  const d = await gt<PoolsResponse>(`tokens/multi/${mints.join(",")}?include=top_pools`);
  let best: { pool: string; mint: string; reserve: number } | null = null;
  for (const p of d.included ?? []) {
    if (p.type !== "pool") continue;
    const tokens = [p.relationships?.base_token?.data.id, p.relationships?.quote_token?.data.id].map((id) => id?.replace(/^solana_/, ""));
    const mint = mints.find((m) => tokens.includes(m));
    const reserve = Number(p.attributes.reserve_in_usd ?? 0);
    if (mint && reserve > (best?.reserve ?? 0)) best = { pool: p.attributes.address, mint, reserve };
  }
  return best ? { pool: best.pool, mint: best.mint } : null;
}

export type Frame = "15m" | "1h" | "1d";
const FRAMES: Record<Frame, string> = {
  "15m": "minute?aggregate=15&limit=96", // last 24 hours
  "1h": "hour?aggregate=1&limit=720", // last 30 days
  "1d": "day?aggregate=1&limit=90", // last 90 days
};

/** Closing USD price of `mint` in `pool`, oldest first, as [ms, price]. */
export async function closes(pool: string, mint: string, frame: Frame): Promise<[number, number][]> {
  const d = await gt<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(
    `pools/${pool}/ohlcv/${FRAMES[frame]}&currency=usd&token=${mint}`,
  );
  return (d.data?.attributes?.ohlcv_list ?? [])
    .filter((r) => r.length >= 5 && r[4] > 0)
    .map((r): [number, number] => [r[0] * 1000, r[4]])
    .sort((a, b) => a[0] - b[0]);
}
