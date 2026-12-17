import "server-only";
// Reads Token-2022 mint extensions over JSON-RPC. SOLANA_RPC_URL picks the node; public nodes are the fallback.
import { cacheLife } from "next/cache";
import type { MintControls, MintInspector } from "@/lib/core/types";
import { tally } from "@/lib/meter";
import { putShared, shared, type Policy } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

/** Nodes to ask, in order. Public nodes rate-limit, so a call moves on to the next one instead of giving up. */
const RPCS = [...new Set([process.env.SOLANA_RPC_URL, "https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"].filter((u): u is string => Boolean(u)))];

/**
 * One JSON-RPC read, tried on each node with a short pause between rounds. A rate limit often comes back as HTTP 200
 * with an `error` body, so that is checked too. Throws when no node answered: the caller must never take "no answer"
 * for "nothing there" (an unread mint is not a mint without rules).
 */
export async function rpcRead<T>(method: string, params: unknown[], rounds = 2): Promise<T> {
  let last = "no node configured";
  for (let round = 0; round < rounds; round++) {
    for (const url of RPCS) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: AbortSignal.timeout(8000),
        });
        // Own node (billed by its provider) and public ones apart.
        await tally("solana", `${url === process.env.SOLANA_RPC_URL ? "own" : "public"} ${method}`, res.status);
        if (!res.ok) { last = `HTTP ${res.status}`; continue; }
        const body = (await res.json()) as { result?: T; error?: { code?: number; message?: string } };
        if (body.error || body.result === undefined) { last = `RPC error ${body.error?.code ?? "no result"}`; continue; }
        return body.result;
      } catch (e) {
        last = e instanceof Error ? e.name : "network error";
      }
    }
    if (round < rounds - 1) await new Promise((ok) => setTimeout(ok, 600 + Math.random() * 400));
  }
  throw new Error(`Solana RPC ${method}: ${last}`);
}

interface Ext { extension: string; state?: Record<string, unknown> }

interface MintInfo { decimals: number; mintAuthority?: string | null; freezeAuthority?: string | null; extensions?: Ext[] }
type MintAccount = { value: { owner?: string; data?: { parsed?: { type?: string; info?: MintInfo } } } | null };

// Every mint Tadashi covers is read by the hourly watch, which leaves what it read here (controlsFresh). So a visit finds
// it already read: the node is asked by the clock, not by the traffic. A visit only asks if the watch missed a pass.
const MINT: Policy = { fresh: 90 * 60, keep: 24 * 3600, waitMs: 5000 };
const mintKey = (mint: string) => `tadashi:sol:mint:${mint}`;
const readMint = async (mint: string): Promise<MintInfo | null> =>
  (await rpcRead<MintAccount>("getAccountInfo", [mint, { encoding: "jsonParsed" }])).value?.data?.parsed?.info ?? null;

async function mintInfo(mint: string): Promise<MintInfo | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  // Throws when no node answered, so a failed read is never cached as "this mint has no rules".
  return shared(kv, mintKey(mint), MINT, () => readMint(mint));
}

/** The scaled-UI multiplier in force now (a scheduled new one counts once its time has come), or null without one. */
function scaledMultiplier(info: MintInfo): number | null {
  const cfg = info.extensions?.find((e) => e.extension === "scaledUiAmountConfig")?.state as
    | { multiplier?: string; newMultiplier?: string; newMultiplierEffectiveTimestamp?: number }
    | undefined;
  if (!cfg) return null;
  let multiplier = cfg.multiplier ? Number(cfg.multiplier) : 1;
  if (cfg.newMultiplier && cfg.newMultiplierEffectiveTimestamp && Date.now() / 1000 >= cfg.newMultiplierEffectiveTimestamp) {
    multiplier = Number(cfg.newMultiplier);
  }
  return Number.isFinite(multiplier) && multiplier > 0 ? multiplier : null;
}

/** Who holds each of the issuer's keys on a mint: the address, or null when nobody does (or the power doesn't exist). */
export type KeyRole = "mint" | "freeze" | "move" | "pause" | "adjust";
export async function mintAuthorities(mint: string): Promise<Record<KeyRole, string | null> | null> {
  const info = await mintInfo(mint);
  if (!info) return null;
  const ext = (name: string, key: string) => {
    const v = info.extensions?.find((e) => e.extension === name)?.state?.[key];
    return typeof v === "string" && v ? v : null;
  };
  return {
    mint: info.mintAuthority ?? null,
    freeze: info.freezeAuthority ?? null,
    move: ext("permanentDelegate", "delegate"),
    pause: ext("pausableConfig", "authority"),
    adjust: ext("scaledUiAmountConfig", "authority"),
  };
}

/** Decimals and the scaled-UI multiplier in force now: what turns a raw amount into what a wallet shows. */
export async function mintUnits(mint: string): Promise<{ decimals: number; multiplier: number } | null> {
  const info = await mintInfo(mint);
  if (!info) return null;
  return { decimals: info.decimals, multiplier: scaledMultiplier(info) ?? 1 };
}

async function controls(mint: string): Promise<MintControls | null> {
  const info = await mintInfo(mint);
  return info ? controlsFrom(mint, info) : null;
}

/** What the mint says this minute, for the watch that records changes. It leaves the reading for every page to use. */
export async function controlsFresh(mint: string): Promise<MintControls | null> {
  const info = await readMint(mint);
  if (info) await putShared(kv, mintKey(mint), MINT, info);
  return info ? controlsFrom(mint, info) : null;
}

/**
 * What an address is on Solana, for the token check: whether it is a token mint, and the name and symbol it gives
 * itself (Token-2022 metadata), if any. Throws when no node answered.
 */
export async function mintIdentity(address: string): Promise<{ isMint: boolean; name: string | null; symbol: string | null }> {
  const result = await rpcRead<MintAccount>("getAccountInfo", [address, { encoding: "jsonParsed" }]);
  const parsed = result.value?.data?.parsed;
  if (!result.value || parsed?.type !== "mint") return { isMint: false, name: null, symbol: null };
  const meta = parsed.info?.extensions?.find((e) => e.extension === "tokenMetadata")?.state as { name?: string; symbol?: string } | undefined;
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null);
  return { isMint: true, name: clean(meta?.name), symbol: clean(meta?.symbol) };
}

function controlsFrom(mint: string, info: MintInfo): MintControls {
  const ext = (name: string) => info.extensions?.find((e) => e.extension === name)?.state;
  const hook = ext("transferHook");
  return {
    mint,
    frozenByDefault: ext("defaultAccountState")?.accountState === "frozen",
    paused: ext("pausableConfig")?.paused === true,
    canFreeze: Boolean(info.freezeAuthority),
    canMoveAnyBalance: Boolean(ext("permanentDelegate")?.delegate),
    canPause: Boolean(ext("pausableConfig")),
    transferHookActive: Boolean(hook?.programId),
    balanceMultiplier: scaledMultiplier(info),
  };
}

export const solanaRpc: MintInspector = { controls };

const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];

/** Raw balances of an owner for the given mints (both token programs). Not cached: balances change. */
export async function rawBalances(owner: string, mints: Set<string>): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>();
  for (const programId of TOKEN_PROGRAMS) {
    const result = await rpcRead<{ value?: { account?: { data?: { parsed?: { info?: { mint: string; tokenAmount: { amount: string } } } } } }[] }>(
      "getTokenAccountsByOwner",
      [owner, { programId }, { encoding: "jsonParsed" }],
      3, // public nodes refuse this call more often than the others
    );
    for (const acc of result.value ?? []) {
      const info = acc.account?.data?.parsed?.info;
      if (!info || !mints.has(info.mint)) continue;
      out.set(info.mint, (out.get(info.mint) ?? BigInt(0)) + BigInt(info.tokenAmount.amount));
    }
  }
  return out;
}

/**
 * Checks a buy on chain: the transaction succeeded, `wallet` signed it, its balance of `mint` went up and its USDC went
 * down (Tadashi's buys are paid in USDC), so moving tokens between two wallets doesn't pass for a purchase.
 * Returns the amount received (raw units), or null if any of that is not true.
 */
export async function verifyBuy(signature: string, wallet: string, mint: string): Promise<bigint | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a parsed transaction, read field by field below
  const tx = await rpcRead<any>("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]).catch(() => null);
  if (!tx || tx.meta?.err) return null;
  const keys = tx.transaction?.message?.accountKeys as { pubkey: string; signer: boolean }[] | undefined;
  if (!keys?.some((k) => k.pubkey === wallet && k.signer)) return null;
  const bal = (list: { owner?: string; mint: string; uiTokenAmount: { amount: string } }[] | undefined, of = mint) =>
    (list ?? []).filter((b) => b.owner === wallet && b.mint === of).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), BigInt(0));
  const gained = bal(tx.meta?.postTokenBalances) - bal(tx.meta?.preTokenBalances);
  const usdc = (list: Parameters<typeof bal>[0]) => bal(list, USDC_MINT_ADDRESS);
  const paid = usdc(tx.meta?.preTokenBalances) - usdc(tx.meta?.postTokenBalances);
  return gained > BigInt(0) && paid > BigInt(0) ? gained : null;
}


/** USDC on Solana mainnet (6 decimals). */
export const USDC_MINT_ADDRESS = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
