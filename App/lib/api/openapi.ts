// The API described for machines (OpenAPI 3.1), served at /api/v1/openapi.json. The limits come from lib/api/plans.ts,
// so this file can't say something the server doesn't enforce. Pure: no I/O.
import { PLAN_IDS, PLANS } from "@/lib/api/plans";

export const API_BASE = "https://www.tadashi.app";
export const API_PATHS = ["/api/v1/check", "/api/v1/tokens", "/api/v1/tokens/{mint}", "/api/v1/wallet/{address}", "/api/v1/usage"] as const;

const str = { type: "string" } as const;
const num = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const nullable = (s: object) => ({ anyOf: [s, { type: "null" }] });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ content: { "application/json": { schema } } });

const errors = {
  "400": { description: "The request is not valid (invalid-request).", ...json(ref("Error")) },
  "401": { description: "No key, or a key Tadashi doesn't know (unauthorized).", ...json(ref("Error")) },
  "403": { description: "The key was switched off (key-disabled).", ...json(ref("Error")) },
  "404": { description: "A stock or token Tadashi doesn't cover (not-covered).", ...json(ref("Error")) },
  "429": { description: "Over the plan's calls per minute (rate-limited) or per month (quota-exceeded). See the retry-after header.", ...json(ref("Error")) },
  "502": { description: "Solana or Jupiter didn't answer (upstream-unavailable). Not counted.", ...json(ref("Error")) },
  "503": { description: "Too many new checks right now (busy). Not counted. See the retry-after header.", ...json(ref("Error")) },
};

const op = (summary: string, description: string, parameters: object[], okSchema: object) => ({
  summary,
  description,
  parameters,
  security: [{ bearer: [] }],
  responses: { "200": { description: "OK", ...json(okSchema) }, ...errors },
});

export function openApiSpec() {
  const plans = PLAN_IDS.map((id) => `${PLANS[id].name}: ${PLANS[id].perMonth} calls a month, ${PLANS[id].perMinute} a minute`).join(". ");
  return {
    openapi: "3.1.0",
    info: {
      title: "Tadashi API",
      version: "1.0.0",
      summary: "The check on a tokenized stock on Solana, as data.",
      description:
        "Before a buy: can a normal wallet buy this token, what can its issuer do to it, and how far is its price from the estimated close. " +
        "Everything is read by Tadashi itself: the rules from each mint on Solana, the price from a Jupiter quote (without Tadashi's buy fee), the estimated close from Tadashi's own samples. " +
        "Facts at the time shown, not investment advice. " +
        `Plans. ${plans}. Calls answered with 5xx are not counted.`,
      contact: { name: "PerkOS", email: "contact@perkos.xyz", url: `${API_BASE}/en/developers` },
      termsOfService: `${API_BASE}/en/terms`,
    },
    servers: [{ url: API_BASE }],
    paths: {
      "/api/v1/check": {
        get: op(
          "Check a stock for an amount",
          "Which of the stock's tokens a normal wallet can buy right now, what each issuer can do, and the price for this amount against the estimated close. The same answer is reused for up to 30 seconds.",
          [
            { name: "ticker", in: "query", required: true, schema: str, example: "NVDA", description: "The stock's ticker. GET /api/v1/tokens lists the ones covered." },
            { name: "amount", in: "query", schema: { type: "integer", minimum: 10, maximum: 100000, default: 500 }, description: "US dollars to buy with. The price depends on it." },
            { name: "lang", in: "query", schema: { type: "string", enum: ["en", "es"], default: "en" }, description: "Language of the sentences in `answer`." },
          ],
          ref("Check"),
        ),
      },
      "/api/v1/tokens": {
        get: op(
          "List the covered tokens and their rules",
          "Every stock token Tadashi covers on Solana with what its mint says: who can hold it and what the issuer can do. No prices.",
          [{ name: "ticker", in: "query", schema: str, example: "TSLA", description: "Keep the tokens of one stock." }],
          { type: "object", properties: { asOf: str, stocks: num, count: num, unread: num, tokens: { type: "array", items: ref("Token") } } },
        ),
      },
      "/api/v1/tokens/{mint}": {
        get: op(
          "The rules of one token",
          "One token by its mint address.",
          [{ name: "mint", in: "path", required: true, schema: str, example: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" }],
          { type: "object", properties: { asOf: str, token: ref("Token"), page: str } },
        ),
      },
      "/api/v1/wallet/{address}": {
        get: op(
          "Check what a wallet holds",
          "The stock tokens a Solana address holds and what the issuer can do to each. Reads public data: nothing is signed or connected.",
          [{ name: "address", in: "path", required: true, schema: str, description: "A Solana address." }],
          {
            type: "object",
            properties: {
              asOf: str, owner: str, count: num, totalUsd: num,
              issuerCanMoveOut: { type: "object", properties: { yes: num, read: num, of: num } },
              holdings: { type: "array", items: { allOf: [ref("Token"), { type: "object", properties: { amount: nullable(num), priceUsd: nullable(num), valueUsd: nullable(num) } }] } },
              page: str,
            },
          },
        ),
      },
      "/api/v1/usage": {
        get: {
          summary: "What this key has used",
          description: "The plan, the calls used this month and per day. Not counted as a call.",
          security: [{ bearer: [] }],
          responses: {
            "200": {
              description: "OK",
              ...json({
                type: "object",
                properties: {
                  key: { type: "object", properties: { id: str, name: str, createdAt: str } },
                  plan: { type: "object", properties: { id: { type: "string", enum: PLAN_IDS }, name: str, priceUsd: num, callsPerMonth: num, callsPerMinute: num } },
                  month: { type: "object", properties: { used: num, remaining: num, resetsAt: str } },
                  days: { type: "array", items: { type: "object", properties: { day: str, calls: num } } },
                },
              }),
            },
            "401": errors["401"],
            "403": errors["403"],
          },
        },
      },
    },
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "Your key: Authorization: Bearer tds_…  Call from your server, never from a browser." } },
      schemas: {
        Error: { type: "object", properties: { error: { type: "object", properties: { code: str, message: str } } } },
        IssuerCan: {
          description: "What the mint lets the issuer do. Null when the mint could not be read: that never means 'nothing'.",
          ...nullable({ type: "object", properties: { freeze: bool, pause: bool, moveOutOfWallet: bool } }),
        },
        Rules: nullable({ type: "object", properties: { newHoldersStartFrozen: bool, transfersPaused: bool, transferHook: bool } }),
        Token: {
          type: "object",
          properties: {
            mint: str, symbol: str, issuer: str, ticker: str, stock: str,
            access: { type: "string", enum: ["open", "issuer-approval", "paused", "unknown"], description: "By the mint's rules alone: open (any wallet can hold it), issuer-approval (only wallets the issuer approved), paused, unknown (not read now)." },
            issuerCan: ref("IssuerCan"),
            rules: ref("Rules"),
          },
        },
        CheckToken: {
          type: "object",
          properties: {
            mint: str, symbol: str, issuer: str,
            canBuy: { ...bool, description: "A normal wallet can buy it right now, for this amount." },
            reason: nullable({ type: "string", enum: ["issuer-approval", "paused", "rules-unread", "quote-unavailable", "no-route"], description: "Why not. rules-unread and quote-unavailable mean Tadashi could not find out now; they say nothing about the token." }),
            issuerCan: ref("IssuerCan"),
            rules: ref("Rules"),
            quote: nullable({
              type: "object",
              description: "A Jupiter quote for this amount, without Tadashi's buy fee. Jupiter's own fees are inside the price.",
              properties: { shares: num, costPerShareUsd: num, priceImpactPct: nullable(num), route: { type: "array", items: str }, feeBps: nullable(num) },
            }),
            gapVsEstimatedClosePct: nullable({ ...num, description: "costPerShareUsd against the estimated close, in percent. Positive: above the close." }),
            flags: {
              type: "array",
              description: "Tadashi's data checks. peers: 5% or more away from the stock's other tokens. thin: the quote moves the price 1% or more. far: 5% or more from the estimated close while the US market is open.",
              items: { type: "object", properties: { kind: { type: "string", enum: ["peers", "thin", "far"] }, pct: num } },
            },
          },
        },
        Check: {
          type: "object",
          properties: {
            ticker: str, name: str, amountUsd: num,
            asOf: { ...str, description: "When this check was computed (ISO 8601)." },
            cached: { ...bool, description: "True when this is a check computed in the last 30 seconds for the same stock and amount." },
            market: { type: "string", enum: ["open", "closed"], description: "The US stock market (NYSE regular hours)." },
            lastClose: str, nextOpen: str,
            estimatedClose: nullable({
              type: "object",
              description: "Tadashi's own estimate: the median price of the stock's tokens in the sample Tadashi took at the close. Null when there is no sample for that close.",
              properties: { priceUsd: num, closeAt: str, sampledAt: str, sampleSize: num, method: str, source: str },
            }),
            tokens: { type: "array", items: ref("CheckToken") },
            lowest: nullable({ type: "object", description: "The buyable token with the lowest price for this amount. A fact, not a suggestion.", properties: { mint: str, symbol: str, issuer: str, costPerShareUsd: num, gapVsEstimatedClosePct: nullable(num) } }),
            spreadUsd: nullable({ ...num, description: "The most a buyable token costs over the lowest one, for this amount." }),
            answer: {
              type: "object",
              description: "The check in words, as tadashi.app shows it.",
              properties: { state: { type: "string", enum: ["ok", "unknown", "none"] }, lang: str, verdict: str, canBuy: str, issuerCan: nullable(str), price: nullable(str) },
            },
            page: str,
            sources: { type: "array", items: str },
            disclaimer: str,
          },
        },
      },
    },
  };
}
