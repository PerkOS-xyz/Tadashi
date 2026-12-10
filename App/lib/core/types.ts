// Tadashi core types. Adapters (CoinGecko today) map their data into these;
// the app only depends on this file, never on a provider's response shape.

export type MarketStatus = "open" | "closed";

/** One tokenized version of a stock (e.g. NVDAx by xStocks on Solana). */
export interface StockVersion {
  coinId: string; // provider id for the token
  symbol: string;
  issuer: string;
  mint: string | null; // Solana mint, null if not on Solana
  priceUsd: number | null;
  volume24hUsd: number | null;
}

/** The market-close reference: what the real stock closed at, measured from tokens. */
export interface CloseReference {
  closeAt: string; // ISO time of the last regular NYSE close
  priceUsd: number;
  method: "median-of-tokens-at-close";
  sampleSize: number; // how many token versions went into the median
}

export interface StockSnapshot {
  rwaId: string;
  name: string;
  symbol: string;
  market: MarketStatus;
  reference: CloseReference | null;
  /** Versions tradable on Solana, each with its gap to the reference (percent). */
  solanaVersions: (StockVersion & { gapPct: number | null; tradable: boolean })[];
  source: "CoinGecko";
  asOf: string;
}

/** Port: anything that can answer "what tokens track this stock, and at what price". */
export interface TokenizedStockSource {
  name: string;
  listVersions(rwaId: string): Promise<{ name: string; symbol: string; versions: StockVersion[] }>;
  priceAt(coinId: string, atUnix: number): Promise<number | null>;
}

/** One price sample of one Solana version, taken by Tadashi itself. */
export interface PriceSample {
  ticker: string;
  mint: string;
  usdPrice: number | null; // price per token as shown in wallets
  usdPricePrescaled: number | null; // price before the issuer's scaled-UI multiplier, if any
  multiplier: number | null;
  liquidityUsd: number | null;
}

/** Port: a live price for many Solana mints at once. */
export interface SolanaPriceSource {
  name: string;
  prices(mints: string[]): Promise<Map<string, Omit<PriceSample, "ticker" | "mint">>>;
}

/** Port: append-only storage for our own close history. */
export interface SnapshotStore {
  name: string;
  append(day: string, record: object): Promise<void>;
  read(day: string): Promise<object[]>;
}
