import { ApiError, withApiKey } from "@/lib/api/gate";
import { getToken } from "@/lib/api/tokens";
import { isSolanaAddress } from "@/lib/core/inputs";

/** One token by its mint: can a normal wallet hold it, and what its issuer can do. Read from the mint on Solana. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/tokens/[mint]">) {
  const { mint } = await ctx.params;
  return withApiKey(req, async ({ now }) => {
    if (!isSolanaAddress(mint)) throw new ApiError("invalid-request", "That is not a Solana mint address.");
    const out = await getToken(mint, now);
    if (!out) throw new ApiError("not-covered");
    if (out.token.access === "unknown") throw new ApiError("upstream-unavailable");
    return out;
  });
}
