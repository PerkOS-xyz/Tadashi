import "server-only";
// Reads Token-2022 mint extensions over JSON-RPC. SOLANA_RPC_URL picks the node; the public one is the fallback.
import { cacheLife } from "next/cache";
import type { MintControls, MintInspector } from "@/lib/core/types";

const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

interface Ext { extension: string; state?: Record<string, unknown> }

async function controls(mint: string): Promise<MintControls | null> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }),
  });
  if (!res.ok) return null;
  const info = (await res.json())?.result?.value?.data?.parsed?.info as { freezeAuthority?: string | null; extensions?: Ext[] } | undefined;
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
