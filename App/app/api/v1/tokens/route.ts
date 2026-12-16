import { ApiError, withApiKey } from "@/lib/api/gate";
import { getTokens } from "@/lib/api/tokens";
import { callParams } from "@/lib/free-pages";

/** Every stock token Tadashi covers on Solana, with its rules read from the mint. ?ticker=NVDA keeps one stock. */
export async function GET(req: Request) {
  return withApiKey(req, async ({ now }) => {
    const ticker = callParams(req).get("ticker");
    if (ticker != null && !/^[A-Za-z0-9.]{1,10}$/.test(ticker)) throw new ApiError("invalid-request", "Pass the stock as ?ticker=NVDA, or leave it out for every token.");
    const out = await getTokens(ticker, now);
    if (!out) throw new ApiError("not-covered");
    // Not one mint could be read: that is Solana not answering, not a fact about the tokens.
    if (out.unread === out.count) throw new ApiError("upstream-unavailable");
    return out;
  });
}
