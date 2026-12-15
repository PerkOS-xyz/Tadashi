import "server-only";
// Gathers what the weekly summary says: the remembered wallet, the followed stocks' rules, the week's changes.
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { getHoldings } from "@/lib/holdings";
import type { Lang } from "@/lib/i18n";
import { readChanges } from "@/lib/mint-watch-store";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { composeWeekly, type FollowedFact, type Weekly } from "@/lib/weekly";

export async function weeklySummary(o: { lang: Lang; owner: string | null; tickers: string[]; now: Date }): Promise<Weekly & { followed: FollowedFact[]; mints: string[] }> {
  const from = new Date(o.now.getTime() - 7 * 86_400_000);
  const stocks = o.tickers.map((t) => SOLANA_STOCKS.find((s) => s.ticker === t)).filter((s): s is (typeof SOLANA_STOCKS)[number] => Boolean(s));
  const holdings = o.owner ? await getHoldings(o.owner, o.now).catch(() => null) : null;
  const mints = new Set([...stocks.flatMap((s) => s.versions.map((v) => v.mint)), ...(holdings?.holdings ?? []).map((h) => h.mint)]);
  const [changes, followed] = await Promise.all([
    mints.size ? readChanges({ since: from, mints, limit: 50 }) : Promise.resolve([]),
    Promise.all(stocks.map(async (s): Promise<FollowedFact> => {
      const cs = await Promise.all(s.versions.map((v) => solanaRpc.controls(v.mint).catch(() => null)));
      return {
        ticker: s.ticker, name: s.name, total: cs.length,
        approvalOnly: cs.filter((c) => c?.frozenByDefault).length,
        paused: cs.filter((c) => c && !c.frozenByDefault && c.paused).length,
        unread: cs.filter((c) => !c).length,
      };
    })),
  ]);
  const wallet = holdings
    ? { count: holdings.holdings.length, movable: holdings.holdings.filter((h) => h.powers?.move).length, unread: holdings.holdings.filter((h) => !h.powers).length }
    : null;
  const w = composeWeekly({ lang: o.lang, from, to: o.now, changes, wallet, followed });
  return { ...w, followed, mints: [...mints] };
}
