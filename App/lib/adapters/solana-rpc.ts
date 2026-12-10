import "server-only";
// Reads Token-2022 mint extensions over JSON-RPC. SOLANA_RPC_URL picks the node; the public one is the fallback.
import { cacheLife } from "next/cache";
import type { MintControls, MintInspector } from "@/lib/core/types";

const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

interface Ext { extension: string; state?: Record<string, unknown> }

interface MintInfo { decimals: number; freezeAuthority?: string | null; extensions?: Ext[] }

async function mintInfo(mint: string): Promise<MintInfo | null> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }),
  });
  if (!res.ok) throw new Error(`RPC ${res.status}`);
  const info = (await res.json())?.result?.value?.data?.parsed?.info as MintInfo | undefined;
  return info ?? null;
}

/** Decimals and the scaled-UI multiplier in force now: what turns a raw amount into what a wallet shows. */
export async function mintUnits(mint: string): Promise<{ decimals: number; multiplier: number } | null> {
  const info = await mintInfo(mint);
  if (!info) return null;
  const cfg = info.extensions?.find((e) => e.extension === "scaledUiAmountConfig")?.state as
    | { multiplier?: string; newMultiplier?: string; newMultiplierEffectiveTimestamp?: number }
    | undefined;
  let multiplier = cfg?.multiplier ? Number(cfg.multiplier) : 1;
  if (cfg?.newMultiplier && cfg.newMultiplierEffectiveTimestamp && Date.now() / 1000 >= cfg.newMultiplierEffectiveTimestamp) {
    multiplier = Number(cfg.newMultiplier);
  }
  return { decimals: info.decimals, multiplier };
}

async function controls(mint: string): Promise<MintControls | null> {
  const info = await mintInfo(mint);
  if (!info) return null;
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
  };
}

export const solanaRpc: MintInspector = { controls };

const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];

/** Raw balances of an owner for the given mints (both token programs). Not cached: balances change. */
export async function rawBalances(owner: string, mints: Set<string>): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>();
  for (const programId of TOKEN_PROGRAMS) {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTokenAccountsByOwner", params: [owner, { programId }, { encoding: "jsonParsed" }] }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`RPC ${res.status}`);
    const body = await res.json();
    if (body.error) throw new Error(`RPC ${body.error.code}`);
    for (const acc of body.result?.value ?? []) {
      const info = acc.account?.data?.parsed?.info;
      if (!info || !mints.has(info.mint)) continue;
      out.set(info.mint, (out.get(info.mint) ?? BigInt(0)) + BigInt(info.tokenAmount.amount));
    }
  }
  return out;
}
