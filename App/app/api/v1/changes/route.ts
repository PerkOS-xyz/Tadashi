import { ApiError, withApiKey } from "@/lib/api/gate";
import { readChanges, watchInfo } from "@/lib/mint-watch-store";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/**
 * What changed in the rules of the stock tokens Tadashi covers, as its hourly watch saw it: pauses, issuer powers,
 * new holders frozen, transfer hooks, balance adjustments. ?since=ISO date (default: 30 days ago), ?ticker=NVDA or
 * ?mint=<address> to narrow it.
 */
export async function GET(req: Request) {
  return withApiKey(req, async ({ now }) => {
    const q = new URL(req.url).searchParams;
    const rawSince = q.get("since");
    const since = rawSince ? new Date(rawSince) : new Date(now.getTime() - 30 * 86_400_000);
    if (Number.isNaN(since.getTime())) throw new ApiError("invalid-request", "Pass since as a date, e.g. ?since=2026-12-01T00:00:00Z.");
    const ticker = q.get("ticker")?.toUpperCase() ?? null;
    const mint = q.get("mint");
    let mints: Set<string> | null = null;
    if (ticker) {
      const s = SOLANA_STOCKS.find((x) => x.ticker === ticker);
      if (!s) throw new ApiError("not-covered");
      mints = new Set(s.versions.map((v) => v.mint));
    }
    if (mint) {
      if (!SOLANA_STOCKS.some((s) => s.versions.some((v) => v.mint === mint))) throw new ApiError("not-covered");
      mints = new Set([...(mints ?? [mint])].filter((m) => m === mint));
    }
    const [changes, watch] = await Promise.all([readChanges({ since, mints, limit: 500 }), watchInfo()]);
    return {
      asOf: now.toISOString(),
      watchingSince: watch.since,
      lastRead: watch.last,
      since: since.toISOString(),
      count: changes.length,
      changes,
    };
  });
}
