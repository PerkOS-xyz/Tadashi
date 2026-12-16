import { cachedApiCheck, renderCheck } from "@/lib/api/check";
import { ApiError, withApiKey } from "@/lib/api/gate";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/core/inputs";
import { callParams } from "@/lib/free-pages";
import { isLang } from "@/lib/i18n";

/**
 * The check on one stock, for an amount in USD: which of its tokens a normal wallet can buy, what each issuer can do,
 * and how far the price is from the estimated close. GET /api/v1/check?ticker=NVDA&amount=500&lang=en
 */
export async function GET(req: Request) {
  return withApiKey(req, async ({ now }) => {
    const q = callParams(req);
    const ticker = (q.get("ticker") ?? "").trim();
    if (!/^[A-Za-z0-9.]{1,10}$/.test(ticker)) throw new ApiError("invalid-request", "Pass the stock as ?ticker=NVDA.");
    const rawAmount = q.get("amount");
    const amount = rawAmount == null || rawAmount === "" ? 500 : Number(rawAmount);
    if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) throw new ApiError("invalid-request", `amount is in US dollars, from ${MIN_AMOUNT} to ${MAX_AMOUNT}.`);
    const rawLang = q.get("lang") ?? "en";
    if (!isLang(rawLang)) throw new ApiError("invalid-request", "lang is en, es, pt or ja.");
    const found = await cachedApiCheck(ticker, Math.round(amount), now);
    if (!found) throw new ApiError("not-covered");
    return renderCheck(found.data, rawLang, found.cached);
  });
}
