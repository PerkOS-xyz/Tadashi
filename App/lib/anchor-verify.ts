// Looks for a receipt's fingerprint on Solana from the visitor's own browser, without going through Tadashi.
// Pure and client-safe: the Verify button and the tests use it.

/** found: a public node returned the transaction and its memo carries the fingerprint. mismatch: the transaction is there
 *  but the memo is different. missing: nodes answered and none has the transaction. unreachable: no node answered at all,
 *  so nothing was checked (public nodes often refuse requests that come from a browser). */
export type AnchorState = "found" | "mismatch" | "missing" | "unreachable";

/** Public nodes to ask from a browser, in order. Not every public node accepts browser requests, so there are several. */
export function browserNodes(network: string, own = process.env.NEXT_PUBLIC_SOLANA_RPC_URL): string[] {
  if (network === "devnet") return ["https://api.devnet.solana.com"];
  return [...new Set([own, "https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"].filter((u): u is string => Boolean(u)))];
}

interface ParsedTx {
  meta?: { err?: unknown } | null;
  transaction?: { message?: { instructions?: { program?: string; parsed?: unknown }[] } };
}

export async function findAnchor(
  signature: string,
  network: string,
  root: string,
  fetchFn: typeof fetch = fetch,
  nodes: string[] = browserNodes(network),
): Promise<{ state: AnchorState; node: string | null }> {
  let answered = false;
  for (const node of nodes) {
    try {
      const res = await fetchFn(node, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] }),
      });
      if (!res.ok) continue; // refused or rate-limited: this node told us nothing
      const body = (await res.json()) as { result?: ParsedTx | null; error?: unknown };
      if (body.error || body.result === undefined) continue;
      answered = true;
      if (body.result === null) continue; // this node doesn't have it; another one may
      const memos = (body.result.transaction?.message?.instructions ?? []).filter((i) => i.program === "spl-memo").map((i) => String(i.parsed));
      const ok = !body.result.meta?.err && memos.includes(`tadashi:${root}`);
      return { state: ok ? "found" : "mismatch", node };
    } catch {
      // blocked by the browser (CORS) or offline: try the next node
    }
  }
  return { state: answered ? "missing" : "unreachable", node: null };
}
