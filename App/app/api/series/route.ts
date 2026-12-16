import { connection } from "next/server";
import { ownHeaders, ownPagesOnly } from "@/lib/access/own-pages";
import { getSeries } from "@/lib/market-board";

const RANGES = { "1d": 1, "1w": 7, "1m": 30, "3m": 90 } as const;

/** Price history for a chart: ?ticker=NVDA&range=1d|1w|1m|3m */
export async function GET(req: Request) {
  await connection();
  const other = ownPagesOnly(req, null);
  if (other) return other;
  const url = new URL(req.url);
  const ticker = (url.searchParams.get("ticker") ?? "").toUpperCase();
  const range = (url.searchParams.get("range") ?? "1d") as keyof typeof RANGES;
  const days = RANGES[range];
  if (!days || !/^[A-Z]{1,6}$/.test(ticker)) return Response.json({ error: "invalid input" }, { status: 400 });
  return Response.json({ ticker, range, points: await getSeries(ticker, days) }, { headers: ownHeaders(req, "public, max-age=60, s-maxage=60") });
}
