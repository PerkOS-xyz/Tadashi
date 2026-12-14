// The estimated close the paid API reports. It is Tadashi's own measure: the median of the prices Tadashi sampled
// for a stock's tokens at the NYSE close (lib/close-snapshot.ts, Jupiter prices kept in Redis). No third-party
// market data goes into it, so the API can hand it out. Pure: the reading from Redis lives in lib/api/check.ts.

export interface CloseRecord {
  at: string;
  close: string | null;
  minutesToClose: number | null;
  forced?: boolean;
  samples: { ticker: string; mint: string; usdPrice?: number | null }[];
}

export interface OwnClose {
  priceUsd: number;
  /** The NYSE close this estimates. */
  closeAt: string;
  /** When Tadashi took the sample used. */
  sampledAt: string;
  /** How many of the stock's tokens had a price in that sample. */
  sampleSize: number;
  method: "median-of-token-prices-at-close";
  source: "tadashi";
}

/** A sample further than this from the close is not "the close". Samples are five minutes apart. */
export const MAX_MINUTES_FROM_CLOSE = 6;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * The close of `ticker` from one day's samples: the sample nearest to `closeIso` that has a price for the stock.
 * Null when that day has no sample near the close (the sampler didn't run, or the day closed early).
 */
export function closeFromSamples(records: CloseRecord[], ticker: string, closeIso: string): OwnClose | null {
  const near = records
    .filter((r) => r.close === closeIso && !r.forced && typeof r.minutesToClose === "number" && Math.abs(r.minutesToClose) <= MAX_MINUTES_FROM_CLOSE)
    // Nearest first; at the same distance, the one taken after the close.
    .sort((a, b) => Math.abs(a.minutesToClose as number) - Math.abs(b.minutesToClose as number) || (a.minutesToClose as number) - (b.minutesToClose as number));
  for (const r of near) {
    const prices = r.samples.filter((s) => s.ticker === ticker && typeof s.usdPrice === "number" && s.usdPrice > 0).map((s) => s.usdPrice as number);
    if (prices.length) return { priceUsd: median(prices), closeAt: closeIso, sampledAt: r.at, sampleSize: prices.length, method: "median-of-token-prices-at-close", source: "tadashi" };
  }
  return null;
}
