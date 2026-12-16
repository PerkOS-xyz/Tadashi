import { connection } from "next/server";
import { tokenLabel } from "@/lib/adapters/jupiter";
import { mintIdentity } from "@/lib/adapters/solana-rpc";
import { isSolanaAddress } from "@/lib/core/inputs";
import { ration, within } from "@/lib/rate";
import { checkToken } from "@/lib/token-check";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/** Is this contract one of the stock tokens Tadashi reads? Free, public data only. ?mint=<address> */
export async function GET(req: Request) {
  await connection();
  const mint = (new URL(req.url).searchParams.get("mint") ?? "").trim();
  if (!isSolanaAddress(mint)) return Response.json({ error: "invalid address" }, { status: 400 });
  if (!(await within(req, "token-check", 30))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("token-check", 60))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60", "cache-control": "no-store" } });
  const covered = SOLANA_STOCKS.some((s) => s.versions.some((v) => v.mint === mint));
  let identity = covered ? null : await mintIdentity(mint).catch(() => null);
  // Most look-alikes are classic SPL tokens whose name lives in Metaplex metadata: Jupiter's token list has it.
  if (identity?.isMint && !identity.name && !identity.symbol) {
    const label = await tokenLabel(mint).catch(() => null);
    if (label) identity = { ...identity, ...label };
  }
  return Response.json(checkToken(mint, covered ? { isMint: true, name: null, symbol: null } : identity), { headers: { "cache-control": "no-store" } });
}
