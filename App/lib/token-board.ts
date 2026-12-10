import "server-only";
// Every stock token on Solana, one row per version: the Expert screener's data.
import { coingecko } from "@/lib/adapters/coingecko";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { marketState } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { getStockSnapshot } from "@/lib/snapshot";

export type Access = "open" | "issuer-approval" | "paused" | "unknown";

export interface TokenRow {
  ticker: string;
  stockName: string;
  symbol: string;
  issuer: string;
  mint: string;
  priceUsd: number | null;
  volume24hUsd: number | null;
  /** Price vs the estimated last close, percent. */
  gapPct: number | null;
  /** Share of this stock's Solana volume that trades in this version, percent. */
  volumeSharePct: number | null;
  liquid: boolean;
  access: Access;
  /** Token-2022 issuer powers read from the mint. */
  powers: { freeze: boolean; pause: boolean; moveAny: boolean; hook: boolean } | null;
}

export async function getTokenBoard(now: Date) {
  const per = await Promise.all(
    SOLANA_STOCKS.map(async (stock) => {
      const snap = await getStockSnapshot(coingecko, stock.rwaId, now).catch(() => null);
      const total = snap?.solanaVersions.reduce((s, v) => s + (v.volume24hUsd ?? 0), 0) ?? 0;
      return Promise.all(
        stock.versions.map(async (reg): Promise<TokenRow> => {
          const v = snap?.solanaVersions.find((x) => x.mint === reg.mint);
          const c = await solanaRpc.controls(reg.mint).catch(() => null);
          return {
            ticker: stock.ticker,
            stockName: stock.name,
            symbol: reg.symbol,
            issuer: reg.issuer,
            mint: reg.mint,
            priceUsd: v?.priceUsd ?? null,
            volume24hUsd: v?.volume24hUsd ?? null,
            gapPct: v?.gapPct ?? null,
            volumeSharePct: total > 0 && v?.volume24hUsd != null ? (v.volume24hUsd / total) * 100 : null,
            liquid: v?.tradable ?? false,
            access: !c ? "unknown" : c.frozenByDefault ? "issuer-approval" : c.paused ? "paused" : "open",
            powers: c ? { freeze: c.canFreeze, pause: c.canPause, moveAny: c.canMoveAnyBalance, hook: c.transferHookActive } : null,
          };
        }),
      );
    }),
  );
  return { asOf: now.toISOString(), market: marketState(now).status, rows: per.flat() };
}

export type TokenBoard = Awaited<ReturnType<typeof getTokenBoard>>;
