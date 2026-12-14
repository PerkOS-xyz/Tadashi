// Tadashi's own data checks on a comparison: do the numbers agree with each other before anyone buys?
// These are Tadashi's rules, not CoinGecko ratings. Pure functions: no I/O, same input, same flags.

/** Thresholds, in percent. */
export const LIMITS = {
  /** All-in cost vs. the other versions of the same stock (their median). */
  peers: 5,
  /** All-in cost vs. the listed price (CoinGecko). A bigger gap means one of the two is wrong (stale price, split, multiplier). */
  listed: 10,
  /** Price impact of the quote for this amount. */
  thin: 1,
  /** All-in cost vs. the estimated close while the US market is open (arbitrage keeps them close then). */
  farOpen: 5,
} as const;

export type FlagKind = "peers" | "listed" | "thin" | "far";
export interface Flag {
  kind: FlagKind;
  pct: number; // signed: + means this version costs more than what it is compared with
}

interface GuardRow {
  mint: string | null;
  priceUsd: number | null;
  costGapPct: number | null;
  quote: { available: boolean; costPerShareUsd: number | null; priceImpactPct: number | null };
}

export type CheckStatus = "pass" | "warn" | "na";
export interface GuardSummary {
  /** Flags per mint; only buyable versions are checked. */
  flags: Record<string, Flag[]>;
  checks: { peers: CheckStatus; listed: CheckStatus; depth: CheckStatus; close: CheckStatus };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function dataChecks(rows: GuardRow[], market: "open" | "closed"): GuardSummary {
  const buyable = rows.filter((r) => r.mint && r.quote.available && r.quote.costPerShareUsd);
  const flags: Record<string, Flag[]> = {};
  const all = median(buyable.map((o) => o.quote.costPerShareUsd as number));
  let listedSeen = 0;
  let closeSeen = 0;
  for (const r of buyable) {
    const cost = r.quote.costPerShareUsd as number;
    const f: Flag[] = [];
    // With 3+ versions, the median of all of them (one outlier can't drag it); with 2, the other one.
    const others = buyable.length >= 3 ? all : median(buyable.filter((o) => o.mint !== r.mint).map((o) => o.quote.costPerShareUsd as number));
    if (others) {
      const p = (cost / others - 1) * 100;
      if (Math.abs(p) >= LIMITS.peers) f.push({ kind: "peers", pct: p });
    }
    if (r.priceUsd) {
      listedSeen++;
      const p = (cost / r.priceUsd - 1) * 100;
      if (Math.abs(p) >= LIMITS.listed) f.push({ kind: "listed", pct: p });
    }
    if (r.quote.priceImpactPct != null && r.quote.priceImpactPct >= LIMITS.thin) f.push({ kind: "thin", pct: r.quote.priceImpactPct });
    if (market === "open" && r.costGapPct != null) {
      closeSeen++;
      if (Math.abs(r.costGapPct) >= LIMITS.farOpen) f.push({ kind: "far", pct: r.costGapPct });
    }
    if (f.length) flags[r.mint as string] = f;
  }
  const any = (k: FlagKind) => Object.values(flags).some((fs) => fs.some((x) => x.kind === k));
  const status = (k: FlagKind, applies: boolean): CheckStatus => (!applies ? "na" : any(k) ? "warn" : "pass");
  return {
    flags,
    checks: {
      peers: status("peers", buyable.length >= 2),
      listed: status("listed", listedSeen > 0),
      depth: status("thin", buyable.length > 0),
      close: status("far", closeSeen > 0),
    },
  };
}

/** A version that disagrees with the others or with its own listed price: shown, but not called the lowest without a warning. */
export const isSuspect = (fs: Flag[] | undefined) => Boolean(fs?.some((f) => f.kind === "peers" || f.kind === "listed"));
