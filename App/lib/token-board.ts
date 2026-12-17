import "server-only";
// Every stock token on Solana, one row per version: the Expert screener's data.
import { coingecko } from "@/lib/adapters/coingecko";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { marketState } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { getStockSnapshot, ownSnapshot } from "@/lib/snapshot";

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
      // CoinGecko first; when it can't answer, Jupiter's prices and volume against Tadashi's own close.
      const snap = await getStockSnapshot(coingecko, stock.rwaId, now).catch(() => ownSnapshot(stock, now)).catch(() => null);
      const total = snap?.solanaVersions.reduce((s, v) => s + (v.volume24hUsd ?? 0), 0) ?? 0;
      const rows = await Promise.all(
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
      return { rows, source: snap?.source ?? null };
    }),
  );
  const used = new Set(per.map((p) => p.source));
  /** Who gave the prices and volumes, as the page names them. */
  const sources = [...(used.has("CoinGecko") ? ["CoinGecko"] : []), ...(used.has("Tadashi") ? ["Jupiter Price API"] : [])];
  return { asOf: now.toISOString(), market: marketState(now).status, sources, rows: per.flatMap((p) => p.rows) };
}

export type TokenBoard = Awaited<ReturnType<typeof getTokenBoard>>;
