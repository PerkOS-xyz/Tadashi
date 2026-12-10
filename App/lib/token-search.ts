// Client-safe search over stock tokens: ticker, company name, token symbol, issuer, or a mint (prefix or full).
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const EXTRA: Record<string, string[]> = {
  GOOGL: ["google", "alphabet"],
  META: ["facebook"],
  SPY: ["s&p", "sp500", "s&p 500", "spdr"],
  MSTR: ["strategy", "microstrategy"],
  AMZN: ["amazon", "amazón"],
};

const norm = (s: string) => s.toLowerCase().replace(/^\$/, "").trim();

/** True when the query names this stock (ticker, name, alias) or any of its tokens (symbol, issuer, mint). */
export function stockMatches(ticker: string, q: string): boolean {
  const n = norm(q);
  if (!n) return true;
  const s = SOLANA_STOCKS.find((x) => x.ticker === ticker);
  if (!s) return false;
  if (s.ticker.toLowerCase().startsWith(n) || s.name.toLowerCase().includes(n)) return true;
  if ((EXTRA[s.ticker] ?? []).some((a) => a.startsWith(n) || n.startsWith(a))) return true;
  return s.versions.some((v) => tokenMatches({ ticker: s.ticker, stockName: s.name, symbol: v.symbol, issuer: v.issuer, mint: v.mint }, q));
}

export function tokenMatches(t: { ticker: string; stockName: string; symbol: string; issuer: string; mint: string }, q: string): boolean {
  const n = norm(q);
  if (!n) return true;
  if (n.length >= 6 && t.mint.toLowerCase().startsWith(n)) return true;
  return (
    t.ticker.toLowerCase().startsWith(n) ||
    t.symbol.toLowerCase().startsWith(n) ||
    t.stockName.toLowerCase().includes(n) ||
    t.issuer.toLowerCase().includes(n) ||
    (EXTRA[t.ticker] ?? []).some((a) => a.startsWith(n) || n.startsWith(a))
  );
}
