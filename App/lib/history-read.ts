import "server-only";
// Reads a wallet's recent transactions in the covered stock tokens from Solana, for lib/history.ts.
import { rpcRead } from "@/lib/adapters/solana-rpc";
import { rowsFromTx, type HistoryRow, type ParsedTx } from "@/lib/history";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const MINTS = new Set(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.mint)));
/** How far back: the latest transactions of each token account, and at most this many in all. */
const PER_ACCOUNT = 50;
const MAX_TX = 150;
/** One wallet can hold any number of accounts for the same token: each is a read, so only this many are looked at. */
const MAX_ACCOUNTS = 40;

export async function walletHistory(owner: string): Promise<{ rows: HistoryRow[]; transactions: number; capped: boolean }> {
  const accounts: string[] = [];
  for (const programId of TOKEN_PROGRAMS) {
    const r = await rpcRead<{ value?: { pubkey: string; account?: { data?: { parsed?: { info?: { mint: string } } } } }[] }>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }], 3);
    for (const a of r.value ?? []) if (MINTS.has(a.account?.data?.parsed?.info?.mint ?? "")) accounts.push(a.pubkey);
  }
  const sigs = new Map<string, number>();
  for (const acc of accounts.slice(0, MAX_ACCOUNTS)) {
    const list = await rpcRead<{ signature: string; slot: number; err: unknown }[]>("getSignaturesForAddress", [acc, { limit: PER_ACCOUNT }]).catch(() => []);
    for (const s of list) if (!s.err) sigs.set(s.signature, s.slot);
  }
  const ordered = [...sigs.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const take = ordered.slice(0, MAX_TX);
  const rows: HistoryRow[] = [];
  for (let i = 0; i < take.length; i += 4) {
    const txs = await Promise.all(take.slice(i, i + 4).map((s) => rpcRead<ParsedTx>("getTransaction", [s, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]).catch(() => null)));
    for (const tx of txs) rows.push(...rowsFromTx(tx, owner));
  }
  return { rows, transactions: take.length, capped: ordered.length > MAX_TX || accounts.length > MAX_ACCOUNTS };
}
