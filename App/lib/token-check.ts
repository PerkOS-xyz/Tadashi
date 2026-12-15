// "Is this the token I think it is?": a contract address checked against the tokens Tadashi reads. A token that is not
// on the list is not called a scam; when it borrows the name of one that is, the real ones are shown. Pure.
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export type TokenCheck =
  | { state: "covered"; ticker: string; stock: string; symbol: string; issuer: string; tokens: number }
  | { state: "lookalike"; name: string | null; symbol: string | null; ticker: string; stock: string; official: { symbol: string; issuer: string; mint: string }[] }
  | { state: "not-listed"; name: string | null; symbol: string | null }
  | { state: "not-a-token" }
  | { state: "unread" };

/** Letters and digits only, upper case: invisible characters and look-alike punctuation don't hide a borrowed name. */
const norm = (s: string) => s.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();

/** The stock whose name or ticker a token's own name or symbol borrows, if any. */
export function borrowedStock(name: string | null, symbol: string | null) {
  const sym = symbol ? norm(symbol) : "";
  const nm = name ? norm(name) : "";
  for (const s of SOLANA_STOCKS) {
    const t = norm(s.ticker);
    const symbols = s.versions.map((v) => norm(v.symbol));
    if (sym && (symbols.includes(sym) || sym === t || sym === `${t}X` || sym === `${t}ON`)) return s;
    if (nm && (nm.includes(norm(s.name)) || symbols.some((v) => nm === v))) return s;
  }
  return null;
}

export function checkToken(address: string, identity: { isMint: boolean; name: string | null; symbol: string | null } | null): TokenCheck {
  for (const s of SOLANA_STOCKS) {
    const v = s.versions.find((x) => x.mint === address);
    if (v) return { state: "covered", ticker: s.ticker, stock: s.name, symbol: v.symbol, issuer: v.issuer, tokens: s.versions.length };
  }
  if (!identity) return { state: "unread" };
  if (!identity.isMint) return { state: "not-a-token" };
  const s = borrowedStock(identity.name, identity.symbol);
  if (s) return { state: "lookalike", name: identity.name, symbol: identity.symbol, ticker: s.ticker, stock: s.name, official: s.versions.map((v) => ({ symbol: v.symbol, issuer: v.issuer, mint: v.mint })) };
  return { state: "not-listed", name: identity.name, symbol: identity.symbol };
}
