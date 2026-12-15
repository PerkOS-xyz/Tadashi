import "server-only";
// Receipts: the server recomputes the check itself (never trusts numbers from the browser), hashes it, stores it.
import { createHash } from "node:crypto";
import type { CheckData } from "@/lib/check";

/** Deterministic JSON: sorted keys, no whitespace. Same input, same root, on any machine (and in the browser). */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(typeof v === "number" && !Number.isFinite(v) ? null : v ?? null);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonical(o[k])).join(",") + "}";
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const round = (n: number | null | undefined, d = 6) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

export function checkReceiptBody(c: CheckData, now: Date, trade?: { signature: string; wallet: string; mint: string }) {
  return {
    kind: "tadashi.check",
    v: 1,
    createdAt: now.toISOString(),
    ticker: c.stock.ticker,
    name: c.stock.name,
    amountUsd: c.amountUsd,
    market: c.market,
    reference: c.reference
      ? { priceUsd: round(c.reference.priceUsd, 4), closeAt: c.reference.closeAt, method: c.reference.method, sampleSize: c.reference.sampleSize }
      : null,
    versions: c.rows.map((r) => ({
      symbol: r.symbol,
      issuer: r.issuer,
      mint: r.mint,
      available: r.quote.available,
      blocked: r.blocked ?? (r.unread ? "rules-unread" : r.quote.reason ?? null),
      shares: round(r.quote.shares),
      costPerShareUsd: round(r.quote.costPerShareUsd, 4),
      costGapPct: round(r.costGapPct, 3),
      priceImpactPct: round(r.quote.priceImpactPct, 4),
      route: r.quote.route,
      feeBps: r.quote.feeBps ?? null,
      powers: r.controls ? { freeze: r.controls.canFreeze, move: r.controls.canMoveAnyBalance, pause: r.controls.canPause } : null,
      flags: (r.mint && c.guard.flags[r.mint]?.map((f) => ({ kind: f.kind, pct: round(f.pct, 3) }))) || [],
    })),
    checks: c.guard.checks,
    tadashiFeeBps: Math.max(0, ...c.rows.map((r) => r.quote.tadashiFeeBps ?? 0)),
    best: c.best ? { symbol: c.best.symbol, issuer: c.best.issuer, mint: c.best.mint, costPerShareUsd: round(c.best.quote.costPerShareUsd, 4) } : null,
    sources: { close: c.source === "Tadashi" ? "Tadashi (Jupiter prices at the close)" : "CoinGecko", quotes: "Jupiter swap v2", mintControls: "Solana mainnet RPC" },
    trade: trade ?? null,
  };
}

export function sealReceipt(body: Record<string, unknown>) {
  const root = sha256(canonical(body));
  return { id: root.slice(0, 12), root, body, anchor: null };
}
