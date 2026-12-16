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
  /** Where the listed prices and the close came from: CoinGecko, or Tadashi's own (Jupiter prices and its close sample) when CoinGecko can't answer. */
  source: "CoinGecko" | "Tadashi";
  asOf: string;
}

/** Port: anything that can answer "what tokens track this stock, and at what price". */
export interface TokenizedStockSource {
  name: string;
  listVersions(rwaId: string): Promise<{ name: string; symbol: string; versions: StockVersion[] }>;
  priceAt(coinId: string, atUnix: number): Promise<number | null>;
  /** Price history of the stock across its tokenized versions: [unix ms, usd] points. */
  history(rwaId: string, days: 1 | 7 | 30 | 90): Promise<[number, number][]>;
  /** Price history of one tokenized version. */
  tokenHistory(coinId: string, days: 1 | 7): Promise<[number, number][]>;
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

/** What a buyer gets for a USD amount through a swap router, or why they can't. */
export interface SwapQuote {
  mint: string;
  amountUsd: number;
  available: boolean;
  shares: number | null; // tokens as a wallet shows them (after any scaled-UI multiplier)
  costPerShareUsd: number | null; // all-in: amount / shares
  priceImpactPct: number | null;
  route: string[];
  reason?: "no-route" | "error";
  feeBps?: number | null; // every fee in the quote, in basis points (Jupiter's, or Tadashi's when on)
  tadashiFeeBps?: number; // Tadashi's share of that, 0 when off
  quotedAt?: string; // when Jupiter gave it (ISO): a repeated or automatic visit is served a saved one
}

/** Port: quotes for buying a mint with USDC. */
export interface SwapQuoteSource {
  name: string;
  /** "saved" (a repeated or automatic visit) may get a quote some minutes old; its time is in quotedAt. */
  quoteUsdc(mint: string, amountUsd: number, pace?: "live" | "saved"): Promise<SwapQuote>;
}

/** What a token's mint lets its issuer do, read from the chain. */
export interface MintControls {
  mint: string;
  frozenByDefault: boolean; // new holders start frozen: only issuer-approved wallets can hold it
  paused: boolean;
  canFreeze: boolean;
  canMoveAnyBalance: boolean; // permanent delegate
  canPause: boolean;
  transferHookActive: boolean;
  /**
   * The issuer's scaled-UI multiplier in force: how much the balances it shows have grown since launch, mostly
   * dividends added to each holder's balance (1.0028 = +0.28%). Null when the mint has no such adjustment.
   */
  balanceMultiplier?: number | null;
}

/** Port: reads mint controls from a Solana RPC. */
export interface MintInspector {
  controls(mint: string): Promise<MintControls | null>;
}

/** A stored receipt: the body that was hashed, its SHA-256 root, and where the root was anchored. */
export interface StoredReceipt {
  id: string;
  root: string;
  body: Record<string, unknown>;
  anchor: { network: string; signature: string; url: string } | null;
  /** Context kept beside the receipt, never hashed: where the request came from. */
  meta?: {
    source?: string;
    requestedBy?: { platform: "x"; userId: string; handle: string; postId: string };
  };
}

/** Port: receipts by id. Written once; only the anchor may be added later. */
export interface ReceiptStore {
  save(r: StoredReceipt): Promise<boolean>; // false if the id already exists
  load(id: string): Promise<StoredReceipt | null>;
  setAnchor(id: string, anchor: NonNullable<StoredReceipt["anchor"]>): Promise<void>;
}

/** Port: writes a receipt root somewhere public and permanent. */
export interface Anchor {
  network: string;
  anchor(text: string): Promise<{ signature: string; url: string }>;
}
