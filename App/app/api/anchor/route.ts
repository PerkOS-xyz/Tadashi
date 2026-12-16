import { connection } from "next/server";
import { rpcRead } from "@/lib/adapters/solana-rpc";
import { ration, within } from "@/lib/rate";

/**
 * A receipt's anchor transaction, read from Solana by the server. Only the Verify button's fallback uses it, when no
 * public node answers the visitor's browser. Public data: it returns the memo instructions and whether the transaction failed.
 */
export async function GET(req: Request) {
  await connection();
  if (!(await within(req, "anchor", 30))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("anchor-reads", 60))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60", "cache-control": "no-store" } });
  const url = new URL(req.url);
  const sig = url.searchParams.get("sig") ?? "";
  const network = url.searchParams.get("network") === "devnet" ? "devnet" : "mainnet";
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) return Response.json({ error: "invalid signature" }, { status: 400 });
  const params = [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }];
  try {
    type Tx = { meta?: { err?: unknown } | null; transaction?: { message?: { instructions?: { program?: string; parsed?: unknown }[] } } } | null;
    let tx: Tx;
    if (network === "devnet") {
      const res = await fetch("https://api.devnet.solana.com", { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params }) });
      const body = (await res.json()) as { result?: Tx; error?: unknown };
      if (!res.ok || body.error || body.result === undefined) throw new Error("devnet did not answer");
      tx = body.result;
    } else {
      tx = await rpcRead<Tx>("getTransaction", params);
    }
    // Only what the check needs: the memo instructions and the error flag.
    const slim = tx && { meta: { err: tx.meta?.err ?? null }, transaction: { message: { instructions: (tx.transaction?.message?.instructions ?? []).filter((i) => i.program === "spl-memo").map((i) => ({ program: i.program, parsed: i.parsed })) } } };
    return Response.json({ tx: slim }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Solana did not answer" }, { status: 502 });
  }
}
