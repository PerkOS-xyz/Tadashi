// Stocks a person follows without holding them: up to three, kept in this browser only (no account, nothing on a
// server unless they ask for Telegram alerts).
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export const FOLLOW_KEY = "tadashi:follow:v1";
export const MAX_FOLLOW = 3;
const TICKERS = new Set(SOLANA_STOCKS.map((s) => s.ticker));

/** The followed tickers from what the browser kept: known tickers only, no repeats, at most three. */
export function parseFollowed(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? [...new Set(v.map((x) => String(x).toUpperCase()).filter((x) => TICKERS.has(x)))].slice(0, MAX_FOLLOW) : [];
  } catch {
    return [];
  }
}

/** Follows or stops following; refuses a fourth. */
export function toggleFollow(list: string[], ticker: string): { list: string[]; full: boolean } {
  const t = ticker.toUpperCase();
  if (list.includes(t)) return { list: list.filter((x) => x !== t), full: false };
  if (list.length >= MAX_FOLLOW) return { list, full: true };
  return { list: [...list, t], full: false };
}
