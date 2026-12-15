// Looks for a receipt's fingerprint on Solana from the visitor's own browser, without going through Tadashi.
// Pure and client-safe: the Verify button and the tests use it.

/** found: a node returned the transaction and its memo carries the fingerprint. mismatch: the transaction is there
 *  but the memo is different, or it failed. missing: a node answered and doesn't have the transaction.
 *  unreachable: no node answered at all, so nothing was checked (public nodes often refuse or stall browser requests). */
export type AnchorState = "found" | "mismatch" | "missing" | "unreachable";
/** Who answered: a public node asked straight from the browser, or Tadashi's server as a fallback. */
export interface AnchorResult { state: AnchorState; node: string | null; via: "browser" | "server" }

/** Public nodes to ask from a browser. Not every public node accepts browser requests, so all are asked at once. */
export function browserNodes(network: string, own = process.env.NEXT_PUBLIC_SOLANA_RPC_URL): string[] {
  if (network === "devnet") return ["https://api.devnet.solana.com"];
  return [...new Set([own, "https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"].filter((u): u is string => Boolean(u)))];
}

interface ParsedTx {
  meta?: { err?: unknown } | null;
  transaction?: { message?: { instructions?: { program?: string; parsed?: unknown }[] } };
}

/** What a parsed transaction says about a fingerprint. */
export function readMemo(tx: ParsedTx, root: string): "found" | "mismatch" {
  const memos = (tx.transaction?.message?.instructions ?? []).filter((i) => i.program === "spl-memo").map((i) => String(i.parsed));
  return !tx.meta?.err && memos.includes(`tadashi:${root}`) ? "found" : "mismatch";
}

const timeout = (ms: number) => (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ms) : undefined);

/**
 * Asks every node at the same time and takes the first one that returns the transaction. A slow or refusing node
 * doesn't hold the answer back: each one gets `timeoutMs`.
 */
export async function findAnchor(
  signature: string,
  network: string,
  root: string,
  fetchFn: typeof fetch = fetch,
  nodes: string[] = browserNodes(network),
  timeoutMs = 7000,
): Promise<AnchorResult> {
  const ask = async (node: string): Promise<"found" | "mismatch" | "missing" | "none"> => {
    try {
      const res = await fetchFn(node, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: timeout(timeoutMs),
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }] }),
      });
      if (!res.ok) return "none"; // refused or rate-limited: this node told us nothing
      const body = (await res.json()) as { result?: ParsedTx | null; error?: unknown };
      if (body.error || body.result === undefined) return "none";
      return body.result === null ? "missing" : readMemo(body.result, root);
    } catch {
      return "none"; // blocked by the browser (CORS), timed out or offline
    }
  };
  if (!nodes.length) return { state: "unreachable", node: null, via: "browser" };
  return new Promise((resolve) => {
    let pending = nodes.length;
    let answered = false;
    for (const node of nodes) {
      void ask(node).then((r) => {
        if (r === "found" || r === "mismatch") return resolve({ state: r, node, via: "browser" });
        if (r === "missing") answered = true;
        if (--pending === 0) resolve({ state: answered ? "missing" : "unreachable", node: null, via: "browser" });
      });
    }
  });
}

/**
 * The fallback when no public node answers this browser: Tadashi's server reads the same transaction from Solana.
 * Less independent, and the button says so; the transaction link stays there for anyone who wants to check without Tadashi.
 */
export async function findAnchorViaServer(signature: string, network: string, root: string, fetchFn: typeof fetch = fetch): Promise<AnchorResult> {
  try {
    const res = await fetchFn(`/api/anchor?sig=${encodeURIComponent(signature)}&network=${encodeURIComponent(network)}`, { signal: timeout(20_000) });
    if (!res.ok) return { state: "unreachable", node: null, via: "server" };
    const body = (await res.json()) as { tx?: ParsedTx | null };
    if (body.tx === undefined) return { state: "unreachable", node: null, via: "server" };
    return { state: body.tx === null ? "missing" : readMemo(body.tx, root), node: null, via: "server" };
  } catch {
    return { state: "unreachable", node: null, via: "server" };
  }
}

/**
 * The whole check the Verify button runs. A public node that says "I don't have it" is not proof: free public nodes
 * keep only recent history, so an older receipt looks missing there. Only a found or different memo from the browser
 * is final; anything else asks Tadashi's server (which reads full history) before saying the fingerprint isn't there.
 * If the server can't answer either, nothing was checked: "unreachable", never "missing".
 */
export async function verifyAnchor(signature: string, network: string, root: string, fetchFn: typeof fetch = fetch, nodes: string[] = browserNodes(network)): Promise<AnchorResult> {
  const browser = await findAnchor(signature, network, root, fetchFn, nodes);
  if (browser.state === "found" || browser.state === "mismatch") return browser;
  const server = await findAnchorViaServer(signature, network, root, fetchFn);
  return server.state === "unreachable" ? { state: "unreachable", node: null, via: "browser" } : server;
}
