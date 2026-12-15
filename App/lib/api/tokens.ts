import { keyHolders } from "@/lib/key-holders-read";
import "server-only";
// The rules of every stock token Tadashi covers, and of the stock tokens a wallet holds. Read from each mint on
// Solana; prices (wallet only) from Jupiter. No third-party market data.
import { jupiter } from "@/lib/adapters/jupiter";
import { mintUnits, rawBalances, solanaRpc } from "@/lib/adapters/solana-rpc";
import { issuerPowers, mintRules, tracksOf } from "@/lib/api/check";
import type { MintControls } from "@/lib/core/types";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export type Access = "open" | "issuer-approval" | "paused" | "unknown";

/** Whether a normal wallet may hold the token, by the mint's rules alone (no quote involved). */
export const accessOf = (c: MintControls | null): Access => (!c ? "unknown" : c.frozenByDefault ? "issuer-approval" : c.paused ? "paused" : "open");

const INDEX = new Map(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => [v.mint, { stock: s, version: v }] as const)));
export const isCoveredMint = (mint: string) => INDEX.has(mint);

export function tokenRow(mint: string, c: MintControls | null) {
  const { stock, version } = INDEX.get(mint)!;
  return {
    mint,
    symbol: version.symbol,
    issuer: version.issuer,
    ticker: stock.ticker,
    stock: stock.name,
    /** "open": any wallet can hold it. "issuer-approval": only wallets the issuer approved. "paused": transfers are paused. "unknown": the mint could not be read now. */
    access: accessOf(c),
    issuerCan: issuerPowers(c),
    rules: mintRules(c),
    tracks: tracksOf(c),
  };
}

export async function getToken(mint: string, now: Date) {
  if (!INDEX.has(mint)) return null;
  const [c, holders] = await Promise.all([solanaRpc.controls(mint).catch(() => null), keyHolders(mint).catch(() => null)]);
  return { asOf: now.toISOString(), token: { ...tokenRow(mint, c), keyHolders: holders }, page: `https://www.tadashi.app/en/s/${INDEX.get(mint)!.stock.ticker}` };
}

/** Every covered token, or the tokens of one stock. Null for a stock Tadashi doesn't cover. */
export async function getTokens(ticker: string | null, now: Date) {
  const stocks = ticker ? SOLANA_STOCKS.filter((s) => s.ticker === ticker.toUpperCase()) : SOLANA_STOCKS;
  if (!stocks.length) return null;
  const mints = stocks.flatMap((s) => s.versions.map((v) => v.mint));
  const tokens = await Promise.all(mints.map(async (m) => tokenRow(m, await solanaRpc.controls(m).catch(() => null))));
  return { asOf: now.toISOString(), stocks: stocks.length, count: tokens.length, unread: tokens.filter((t) => t.access === "unknown").length, tokens };
}

/** The stock tokens an address holds, with what the issuer can do to each. Throws when the wallet could not be read. */
export async function getWallet(owner: string, now: Date) {
  const raw = await rawBalances(owner, new Set(INDEX.keys()));
  const held = [...raw.entries()].filter(([, amt]) => amt > BigInt(0));
  const prices = held.length ? await jupiter.prices(held.map(([m]) => m)).catch(() => new Map()) : new Map();
  const rows = await Promise.all(
    held.map(async ([mint, amt]) => {
      const [units, c] = await Promise.all([mintUnits(mint).catch(() => null), solanaRpc.controls(mint).catch(() => null)]);
      const amount = units ? (Number(amt) / 10 ** units.decimals) * units.multiplier : null;
      const priceUsd: number | null = prices.get(mint)?.usdPrice ?? null;
      return { ...tokenRow(mint, c), amount, priceUsd, valueUsd: amount != null && priceUsd != null ? amount * priceUsd : null };
    }),
  );
  // Dust under a cent is left out, as on the page. A holding without a price is kept: it is still a holding.
  const holdings = rows.filter((h) => h.valueUsd == null || h.valueUsd >= 0.01).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  const known = holdings.filter((h) => h.issuerCan);
  return {
    asOf: now.toISOString(),
    owner,
    count: holdings.length,
    totalUsd: holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0),
    /** In how many of the holdings whose rules were read the issuer can move the tokens out of the wallet. */
    issuerCanMoveOut: { yes: known.filter((h) => h.issuerCan!.moveOutOfWallet).length, read: known.length, of: holdings.length },
    holdings,
    page: "https://www.tadashi.app/en/app",
  };
}
