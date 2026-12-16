import "server-only";
// Where the real stock's price comes from (the share on the US exchange, not a token). Each source is used only if its
// key is set; the cron (lib/stock-price/store.ts) tries them in order. Pages never call these: they read Redis.

export interface Quote { price: number; at: number } // at: ms of the price
export interface StockPriceSource {
  name: string;
  configured: () => boolean;
  /** Prices for these tickers; a ticker it couldn't price is just missing from the map. */
  prices: (tickers: string[]) => Promise<Map<string, Quote>>;
}

/** A refusal for the key or the plan (401, 403, 429): the source is paused, not retried right away. */
export class Refused extends Error {
  constructor(public source: string, public status: number) { super(`${source} ${status}`); }
}

async function getJson<T>(source: string, url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(5_000) });
  if (res.status === 401 || res.status === 403 || res.status === 429) throw new Refused(source, res.status);
  if (!res.ok) throw new Error(`${source} ${res.status}`);
  return res.json() as Promise<T>;
}

// Pyth (Hermes): every ticker in one call. Feed ids are looked up once per process from the equity list.
const PYTH = () => (process.env.PYTH_HERMES_URL || "https://hermes.pyth.network").replace(/\/$/, "");
let pythIds: Map<string, string> | null = null;
export const pyth: StockPriceSource = {
  name: "pyth",
  configured: () => Boolean(process.env.PYTH_API_KEY),
  async prices(tickers) {
    const auth = { authorization: `Bearer ${process.env.PYTH_API_KEY}` };
    if (!pythIds) {
      const feeds = await getJson<{ id: string; attributes: { symbol?: string } }[]>("pyth", `${PYTH()}/v2/price_feeds?asset_type=equity`, auth);
      pythIds = new Map(feeds.flatMap((f) => {
        const m = /^Equity\.US\.([A-Z.]+)\/USD$/.exec(f.attributes.symbol ?? "");
        return m ? [[m[1], f.id] as [string, string]] : [];
      }));
    }
    const ids = tickers.flatMap((t) => (pythIds!.get(t) ? [[t, pythIds!.get(t)!] as const] : []));
    if (!ids.length) return new Map();
    const q = ids.map(([, id]) => `ids%5B%5D=${id}`).join("&");
    const d = await getJson<{ parsed?: { id: string; price: { price: string; expo: number; publish_time: number } }[] }>("pyth", `${PYTH()}/v2/updates/price/latest?${q}&parsed=true`, auth);
    const out = new Map<string, Quote>();
    for (const p of d.parsed ?? []) {
      const t = ids.find(([, id]) => id.replace(/^0x/, "") === p.id.replace(/^0x/, ""))?.[0];
      const price = Number(p.price.price) * 10 ** p.price.expo;
      if (t && price > 0) out.set(t, { price, at: p.price.publish_time * 1000 });
    }
    return out;
  },
};

// Alpaca (IEX feed on the free plan): every ticker in one call.
export const alpaca: StockPriceSource = {
  name: "alpaca",
  configured: () => Boolean(process.env.ALPACA_KEY_ID && process.env.ALPACA_SECRET_KEY),
  async prices(tickers) {
    const d = await getJson<Record<string, { latestTrade?: { p: number; t: string } }>>(
      "alpaca",
      `https://data.alpaca.markets/v2/stocks/snapshots?symbols=${tickers.join(",")}&feed=${process.env.ALPACA_FEED || "iex"}`,
      { "APCA-API-KEY-ID": process.env.ALPACA_KEY_ID!, "APCA-API-SECRET-KEY": process.env.ALPACA_SECRET_KEY! },
    );
    const out = new Map<string, Quote>();
    for (const t of tickers) {
      const tr = d[t]?.latestTrade;
      if (tr && tr.p > 0) out.set(t, { price: tr.p, at: Date.parse(tr.t) });
    }
    return out;
  },
};

// Finnhub: one call per ticker (60 a minute on the free plan; at most 10 a minute here).
export const finnhub: StockPriceSource = {
  name: "finnhub",
  configured: () => Boolean(process.env.FINNHUB_API_KEY),
  async prices(tickers) {
    const out = new Map<string, Quote>();
    for (const t of tickers) {
      const d = await getJson<{ c?: number; t?: number }>("finnhub", `https://finnhub.io/api/v1/quote?symbol=${t}&token=${process.env.FINNHUB_API_KEY}`);
      if (d.c && d.c > 0 && d.t) out.set(t, { price: d.c, at: d.t * 1000 });
    }
    return out;
  },
};

// Twelve Data: one call for every ticker, but each ticker counts against the day's credits: kept for last.
export const twelveData: StockPriceSource = {
  name: "twelvedata",
  configured: () => Boolean(process.env.TWELVEDATA_API_KEY),
  async prices(tickers) {
    const d = await getJson<Record<string, { price?: string }> & { price?: string }>(
      "twelvedata", `https://api.twelvedata.com/price?symbol=${tickers.join(",")}&apikey=${process.env.TWELVEDATA_API_KEY}`,
    );
    const out = new Map<string, Quote>();
    const at = Date.now(); // no time in the answer: it is the latest price
    if (tickers.length === 1) {
      if (Number(d.price) > 0) out.set(tickers[0], { price: Number(d.price), at });
    } else for (const t of tickers) if (Number(d[t]?.price) > 0) out.set(t, { price: Number(d[t]!.price), at });
    return out;
  },
};

/** In the order they are tried. */
export const SOURCES: StockPriceSource[] = [pyth, alpaca, finnhub, twelveData];
