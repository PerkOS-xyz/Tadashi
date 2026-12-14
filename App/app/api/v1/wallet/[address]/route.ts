import { ApiError, withApiKey } from "@/lib/api/gate";
import { getWallet } from "@/lib/api/tokens";
import { isSolanaAddress } from "@/lib/core/inputs";

/** The stock tokens a Solana address holds, and what the issuer can do to each. Public data: no signature, no connection. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/wallet/[address]">) {
  const { address } = await ctx.params;
  return withApiKey(req, async ({ now }) => {
    if (!isSolanaAddress(address)) throw new ApiError("invalid-request", "That is not a Solana address.");
    return getWallet(address, now);
  });
}
