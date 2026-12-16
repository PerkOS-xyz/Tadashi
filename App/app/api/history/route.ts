import { connection } from "next/server";
import { toCsv } from "@/lib/history";
import { walletHistory } from "@/lib/history-read";
import { isSolanaAddress } from "@/lib/holdings";
import { ration, within } from "@/lib/rate";

/**
 * A wallet's movements in the covered stock tokens, read from Solana: ?owner=<address>&format=csv (a file for an
 * accountant) or json. Public data; nothing is stored. Slow (one read per transaction), so few per minute.
 */
export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  const owner = (q.get("owner") ?? "").trim();
  if (!isSolanaAddress(owner)) return Response.json({ error: "invalid address" }, { status: 400 });
  if (!(await within(req, "history", 3))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("history", 20))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60", "cache-control": "no-store" } });
  const h = await walletHistory(owner).catch(() => null);
  if (!h) return Response.json({ error: "Solana didn't answer. Try again in a minute." }, { status: 502 });
  if (q.get("format") === "json") return Response.json(h, { headers: { "cache-control": "private, no-store" } });
  return new Response(toCsv(h.rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="tadashi-${owner.slice(0, 4)}-${owner.slice(-4)}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
