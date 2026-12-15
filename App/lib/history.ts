// A wallet's movements in the stock tokens Tadashi covers, for an accountant: one row per token per transaction,
// read from Solana. USD is the USDC that moved in the same transaction (a swap); a plain transfer has no USD.
// It does not compute taxes or gains. Pure (the reading of Solana is in lib/history-read.ts).
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export interface HistoryRow {
  date: string;
  signature: string;
  ticker: string;
  symbol: string;
  issuer: string;
  type: "buy" | "sell" | "received" | "sent";
  tokens: number;
  usd: number | null;
  usdPerToken: number | null;
  networkFeeSol: number | null;
}

interface Bal { owner?: string; mint: string; uiTokenAmount: { amount: string; decimals: number } }
export interface ParsedTx {
  blockTime?: number | null;
  meta?: { err?: unknown; fee?: number; preBalances?: number[]; postBalances?: number[]; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } | null;
  transaction?: { signatures?: string[]; message?: { accountKeys?: ({ pubkey: string } | string)[] } };
}

const COVERED = new Map(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => [v.mint, { ticker: s.ticker, symbol: v.symbol, issuer: v.issuer }] as const)));

const sum = (list: Bal[] | undefined, owner: string, mint: string) => {
  let raw = BigInt(0), decimals = 0;
  for (const b of list ?? []) if (b.owner === owner && b.mint === mint) { raw += BigInt(b.uiTokenAmount.amount); decimals = b.uiTokenAmount.decimals; }
  return { raw, decimals };
};
const toNum = (raw: bigint, decimals: number) => Number(raw) / 10 ** decimals;

export function rowsFromTx(tx: ParsedTx | null, owner: string): HistoryRow[] {
  if (!tx || tx.meta?.err || !tx.blockTime) return [];
  const signature = tx.transaction?.signatures?.[0] ?? "";
  const mints = new Set([...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])].filter((b) => b.owner === owner && COVERED.has(b.mint)).map((b) => b.mint));
  if (!mints.size) return [];
  const pre = sum(tx.meta?.preTokenBalances, owner, USDC), post = sum(tx.meta?.postTokenBalances, owner, USDC);
  const usdcDelta = toNum(post.raw - pre.raw, post.decimals || pre.decimals || 6);
  const first = tx.transaction?.message?.accountKeys?.[0];
  const payer = typeof first === "string" ? first : first?.pubkey;
  const fee = payer === owner && tx.meta?.fee != null ? tx.meta.fee / 1e9 : null;
  // Did anything else of the owner's move: another token, or SOL beyond the network fee (and account rent)?
  const owned = new Set([...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])].filter((b) => b.owner === owner).map((b) => b.mint));
  const otherToken = [...owned].some((m) => m !== USDC && !mints.has(m) && sum(tx.meta?.preTokenBalances, owner, m).raw !== sum(tx.meta?.postTokenBalances, owner, m).raw);
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const idx = keys.findIndex((k) => (typeof k === "string" ? k : k.pubkey) === owner);
  const solDelta = idx >= 0 && tx.meta?.preBalances && tx.meta?.postBalances ? (tx.meta.postBalances[idx] - tx.meta.preBalances[idx] + (payer === owner ? tx.meta.fee ?? 0 : 0)) / 1e9 : 0;
  const otherMoved = otherToken || Math.abs(solDelta) > 0.01;
  const rows: HistoryRow[] = [];
  for (const mint of mints) {
    const a = sum(tx.meta?.preTokenBalances, owner, mint), b = sum(tx.meta?.postTokenBalances, owner, mint);
    const delta = b.raw - a.raw;
    if (delta === BigInt(0)) continue;
    const tokens = Math.abs(toNum(delta, b.decimals || a.decimals));
    const up = delta > BigInt(0);
    // One stock token against USDC only is a swap with a price in USD. Against something else (SOL, another token)
    // it is still a buy or a sell, without a USD price. Nothing moving the other way is a transfer.
    const usdcSwap = mints.size === 1 && !otherMoved && Math.abs(usdcDelta) > 0 && (up ? usdcDelta < 0 : usdcDelta > 0);
    const swap = usdcSwap || (mints.size === 1 && otherMoved);
    const usd = usdcSwap ? Math.abs(usdcDelta) : null;
    const c = COVERED.get(mint)!;
    rows.push({
      date: new Date(tx.blockTime * 1000).toISOString(), signature, ticker: c.ticker, symbol: c.symbol, issuer: c.issuer,
      type: swap ? (up ? "buy" : "sell") : up ? "received" : "sent",
      tokens, usd, usdPerToken: usd != null && tokens > 0 ? usd / tokens : null, networkFeeSol: rows.length ? null : fee,
    });
  }
  return rows;
}

const cell = (v: string | number | null) => {
  if (v == null) return "";
  const s = typeof v === "number" ? String(Number(v.toFixed(9))) : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const CSV_HEADER = ["date_utc", "signature", "stock", "token", "issuer", "type", "tokens", "usd", "usd_per_token", "network_fee_sol"];

export function toCsv(rows: HistoryRow[]): string {
  const lines = rows.map((r) => [r.date, r.signature, r.ticker, r.symbol, r.issuer, r.type, r.tokens, r.usd, r.usdPerToken, r.networkFeeSol].map(cell).join(","));
  return [CSV_HEADER.join(","), ...lines].join("\n") + "\n";
}
