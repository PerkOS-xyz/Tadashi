// The API described for machines (OpenAPI 3.1), served at /api/v1/openapi.json. The limits come from lib/api/plans.ts,
// so this file can't say something the server doesn't enforce. Pure: no I/O.
import { PLAN_IDS, PLANS } from "@/lib/api/plans";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/core/inputs";
import { PRICE_USD } from "@/lib/x402/price";

export const API_BASE = "https://www.tadashi.app";
export const API_PATHS = ["/api/v1/check", "/api/v1/tokens", "/api/v1/tokens/{mint}", "/api/v1/wallet/{address}", "/api/v1/changes", "/api/v1/keys", "/api/v1/webhook", "/api/v1/usage", "/api/v1/billing", "/api/v1/billing/confirm"] as const;

const str = { type: "string" } as const;
const num = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const nullable = (s: object) => ({ anyOf: [s, { type: "null" }] });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ content: { "application/json": { schema } } });
/** Who holds one of the issuer's keys (lib/key-holders.ts). */
const holderSchema = { anyOf: [
  { type: "object", properties: { kind: { const: "none" } } },
  { type: "object", properties: { kind: { const: "single-key" }, address: str } },
  { type: "object", properties: { kind: { const: "multisig" }, address: str, threshold: nullable(num), members: nullable(num), timeLockSeconds: nullable(num) } },
  { type: "object", properties: { kind: { const: "program" }, address: str, program: nullable(str) } },
  { type: "object", properties: { kind: { const: "unread" }, address: str } },
] };

const errors = {
  "400": { description: "The request is not valid (invalid-request).", ...json(ref("Error")) },
  "401": { description: "No key, or a key Tadashi doesn't know (unauthorized).", ...json(ref("Error")) },
  "403": { description: "The key was switched off (key-disabled).", ...json(ref("Error")) },
  "404": { description: "A stock or token Tadashi doesn't cover (not-covered).", ...json(ref("Error")) },
  "429": { description: "Over the plan's calls per minute (rate-limited) or per month (quota-exceeded). See the retry-after header.", ...json(ref("Error")) },
  "502": { description: "Solana or Jupiter didn't answer (upstream-unavailable). Not counted.", ...json(ref("Error")) },
  "503": { description: "Too many new checks right now (busy). Not counted. See the retry-after header.", ...json(ref("Error")) },
};

/** Reading calls can also be paid for one by one, without a key (lib/x402). */
const payOrKey = [{ bearer: [] }, { x402: [] }];
const payment402 = {
  "402": {
    description: `No key and no payment, or a payment that was not accepted (payment-required). The call costs $${PRICE_USD} in USDC on Solana with x402 version 2: the terms are in the PAYMENT-REQUIRED header (base64 JSON) and in accepts. Send the same request with PAYMENT-SIGNATURE. The answer carries PAYMENT-RESPONSE with the transaction.`,
    headers: { "PAYMENT-REQUIRED": { schema: str } },
    ...json({ type: "object", properties: { error: { type: "object", properties: { code: str, message: str } }, x402Version: num, accepts: { type: "array", items: { type: "object" } } } }),
  },
};

const op = (summary: string, description: string, parameters: object[], okSchema: object) => ({
  summary,
  description,
  parameters,
  security: payOrKey,
  responses: { "200": { description: "OK", ...json(okSchema) }, ...errors, ...payment402 },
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
        `Plans. ${plans}. Calls answered with 5xx are not counted. Without a key, a program can pay for a single call: $${PRICE_USD} in USDC on Solana, with x402.`,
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
            { name: "amount", in: "query", schema: { type: "integer", minimum: MIN_AMOUNT, maximum: MAX_AMOUNT, default: 500 }, description: "US dollars to buy with. The price depends on it." },
            { name: "lang", in: "query", schema: { type: "string", enum: ["en", "es", "pt", "ja"], default: "en" }, description: "Language of the sentences in `answer`: English, Spanish, Brazilian Portuguese or Japanese." },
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
          "One token by its mint address, with who holds each of the issuer's keys: create new tokens (mint), freeze, move out of any wallet (move), pause, adjust balances (adjust). Each holder is nobody, one single key (an address with a private key), a Squads multisig (how many must approve, of how many, and the waiting time in seconds) or a program. keyHolders is null when the mint could not be read.",
          [{ name: "mint", in: "path", required: true, schema: str, example: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" }],
          { type: "object", properties: { asOf: str, token: { allOf: [ref("Token"), { type: "object", properties: { keyHolders: nullable({ type: "object", properties: { mint: holderSchema, freeze: holderSchema, move: holderSchema, pause: holderSchema, adjust: holderSchema } }) } }] }, page: str } },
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
      "/api/v1/changes": {
        get: {
          summary: "Changes in the tokens' rules",
          description:
            "What changed in the rules of the stock tokens Tadashi covers, as its hourly watch saw it: transfers paused, new holders frozen, issuer powers (freeze, move out of any wallet, pause), transfer hooks and balance adjustments. A mint that could not be read is never reported as a change. Newest first.",
          security: payOrKey,
          parameters: [
            { name: "since", in: "query", schema: { type: "string", format: "date-time" }, description: "Default: 30 days ago." },
            { name: "ticker", in: "query", schema: { type: "string" }, description: "One stock, e.g. NVDA." },
            { name: "mint", in: "query", schema: { type: "string" }, description: "One token's mint address." },
          ],
          responses: {
            "200": {
              description: "OK",
              ...json({
                type: "object",
                properties: {
                  asOf: str, watchingSince: nullable(str), lastRead: nullable(str), since: str, count: num,
                  changes: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        at: str, mint: str, ticker: str, symbol: str, issuer: str,
                        field: { type: "string", enum: ["paused", "frozenByDefault", "move", "freeze", "pause", "hook", "multiplier"] },
                        from: { type: ["boolean", "number", "null"] },
                        to: { type: ["boolean", "number", "null"] },
                      },
                    },
                  },
                },
              }),
            },
            "400": errors["400"],
            "401": errors["401"],
            ...payment402,
            "403": errors["403"],
            "404": errors["404"],
            "429": errors["429"],
          },
        },
      },
      "/api/v1/keys": {
        post: {
          summary: "Get a free Trial key with a Solana wallet",
          description: "The wallet signs this exact text (a message, not a transaction) and sends it here within 5 minutes:\n\nTadashi · API key\nGive this wallet its free Trial API key.\nThis doesn't move funds or cost anything.\nWallet: {address}\nTime: {ISO 8601 time}\n\nOne key per wallet, shown once. For a wallet that lost its key, the second line is 'Replace my API key with a new one. The old one stops working.' and the body carries replace: true: the new key keeps the plan and the usage. Needs no key.",
          security: [],
          requestBody: { required: true, ...json({ type: "object", required: ["address", "message", "signature"], properties: { address: str, message: str, signature: { type: "string", description: "The ed25519 signature of the message, in base64." }, replace: bool } }) },
          responses: {
            "200": { description: "OK", ...json({ type: "object", properties: { key: str, id: str, plan: str, callsPerMonth: num, callsPerMinute: num, replaced: bool, note: str } }) },
            "401": { description: "The signature doesn't match, or is too old (bad-signature).", ...json(ref("Error")) },
            "403": errors["403"],
            "409": { description: "This wallet already has a key (key-exists), or the signature was used before (already-used).", ...json(ref("Error")) },
            "429": { description: "Too many new keys today from here (daily-limit), or too many requests (rate-limited).", ...json(ref("Error")) },
            "502": { description: "The key could not be saved. Nothing was created.", ...json(ref("Error")) },
          },
        },
      },
      "/api/v1/webhook": {
        get: {
          summary: "This key's webhook",
          description: "The address that gets rule changes, and the last delivery. Not counted as a call.",
          security: [{ bearer: [] }],
          responses: { "200": { description: "OK", ...json({ type: "object", properties: { webhook: nullable({ type: "object", properties: { url: str, createdAt: str, lastDelivery: nullable({ type: "object", properties: { at: str, status: nullable(num), event: str } }) } }) } }) }, "401": errors["401"], "429": errors["429"] },
        },
        put: {
          summary: "Set the webhook (Starter and Pro)",
          description: "One https address on a public host name. When the hourly watch sees a rule change, it gets one POST: {event: \"rules.changed\", at, count, changes} with the same items as /api/v1/changes, signed in x-tadashi-signature as sha256=HMAC-SHA256(secret, raw body). The secret is returned only here; setting the webhook again makes a new one. One try per change, no retries. Not counted as a call.",
          security: [{ bearer: [] }],
          requestBody: { required: true, ...json({ type: "object", required: ["url"], properties: { url: str } }) },
          responses: { "200": { description: "OK", ...json({ type: "object", properties: { webhook: { type: "object" }, secret: str } }) }, "400": errors["400"], "401": errors["401"], "429": errors["429"] },
        },
        post: {
          summary: "Send a test event",
          description: "Sends {event: \"test\", count: 0, changes: []} to the webhook, signed, and says what the address answered. Not counted as a call.",
          security: [{ bearer: [] }],
          responses: { "200": { description: "OK", ...json({ type: "object", properties: { delivered: { type: "boolean" }, status: nullable(num) } }) }, "400": errors["400"], "401": errors["401"], "404": errors["404"], "429": errors["429"] },
        },
        delete: {
          summary: "Remove the webhook",
          description: "Not counted as a call.",
          security: [{ bearer: [] }],
          responses: { "200": { description: "OK", ...json({ type: "object", properties: { webhook: { type: "null" } } }) }, "401": errors["401"], "429": errors["429"] },
        },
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
      "/api/v1/billing": {
        get: {
          summary: "How to pay for a plan",
          description:
            "Plans are paid in USDC on Solana, 30 days per payment, and nothing renews by itself. This returns the address to pay, this key's payment reference and a Solana Pay link per plan. " +
            "The reference goes on the transfer as a read-only account: it is what ties the payment to the key. Not counted as a call.",
          security: [{ bearer: [] }],
          responses: { "200": { description: "OK", ...json(ref("Billing")) }, "401": errors["401"], "403": errors["403"] },
        },
      },
      "/api/v1/billing/confirm": {
        post: {
          summary: "Confirm a payment",
          description:
            "After paying: Tadashi reads this key's payments on Solana and switches the plan on. A payment is counted once. Paying a multiple of the price pays for that many periods. " +
            "Time left on the same plan is kept; a payment for a different plan starts that plan now. When the paid time ends, the key works with the Trial limits until the next payment. Not counted as a call.",
          security: [{ bearer: [] }],
          requestBody: { required: true, ...json({ type: "object", required: ["plan"], properties: { plan: { type: "string", enum: PLAN_IDS.filter((id) => PLANS[id].priceUsd > 0) }, signature: { type: "string", description: "Optional: the payment's transaction signature on Solana, to look at that one only." } } }) },
          responses: {
            "200": {
              description: "What was counted. `credited` is empty when no new payment was found.",
              ...json({
                type: "object",
                properties: {
                  credited: { type: "array", items: { type: "object", properties: { signature: str, amountUsd: num, months: num } } },
                  unmatched: { type: "array", description: "Payments found that don't cover the plan asked for. They are not counted and can still be confirmed for another plan.", items: { type: "object", properties: { signature: str, amountUsd: num, why: str } } },
                  plan: { type: "string", enum: PLAN_IDS },
                  paidUntil: nullable(str),
                  paidTimeOver: bool,
                  message: str,
                },
              }),
            },
            "400": errors["400"],
            "401": errors["401"],
            "403": errors["403"],
            "429": errors["429"],
            "502": errors["502"],
            "503": { description: "Paying from the API is not switched on (payments-off), or a confirmation is already running (busy).", ...json(ref("Error")) },
          },
        },
      },
    },
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "Your key: Authorization: Bearer tds_…  Call from your server, never from a browser." }, x402: { type: "apiKey", in: "header", name: "PAYMENT-SIGNATURE", description: "Instead of a key: an x402 version 2 payment for this call, in USDC on Solana (base64 JSON). Ask without it to get the terms." } },
      schemas: {
        Error: { type: "object", properties: { error: { type: "object", properties: { code: str, message: str } } } },
        Billing: {
          type: "object",
          properties: {
            key: { type: "object", properties: { id: str, name: str } },
            plan: { type: "string", enum: PLAN_IDS, description: "The plan of the key." },
            paidUntil: nullable(str),
            paidTimeOver: { ...bool, description: "The paid time ran out: the Trial limits apply until the next payment." },
            limitsInForce: { type: "string", enum: PLAN_IDS },
            pay: {
              type: "object",
              properties: {
                on: { ...bool, description: "False when paying from the API is not switched on; then write to contact@perkos.xyz." },
                network: str, token: str, mint: str,
                recipient: { ...str, description: "Tadashi's treasury wallet." },
                reference: { ...str, description: "This key's payment reference. Add it to the transfer as a read-only, non-signer account." },
                daysPerPayment: num,
                plans: { type: "array", items: { type: "object", properties: { id: str, name: str, priceUsd: num, solanaPay: { ...str, description: "A Solana Pay transfer request: open it in a wallet or show it as a QR code." } } } },
                steps: { type: "array", items: str },
              },
            },
          },
        },
        IssuerCan: {
          description: "What the mint lets the issuer do. Null when the mint could not be read: that never means 'nothing'.",
          ...nullable({ type: "object", properties: { freeze: bool, pause: bool, moveOutOfWallet: bool } }),
        },
        Rules: nullable({ type: "object", properties: { newHoldersStartFrozen: bool, transfersPaused: bool, transferHook: bool } }),
        Tracks: {
          type: "object",
          description: "How much of the real stock one token is. Every covered issuer designs its token to track one share. Issuers that reinvest dividends (or apply other adjustments) do it with a multiplier on the mint that scales every balance.",
          properties: {
            sharesPerToken: { type: "number", enum: [1] },
            balanceMultiplier: nullable({ ...num, description: "The multiplier in force, read on the mint: 1.0028 means the issuer has adjusted balances +0.28% since the token launched (reinvested dividends, or other adjustments such as splits). It is not what one holder received. Null when the token has none, or when the mint could not be read." }),
          },
        },
        Token: {
          type: "object",
          properties: {
            mint: str, symbol: str, issuer: str, ticker: str, stock: str,
            access: { type: "string", enum: ["open", "issuer-approval", "paused", "unknown"], description: "By the mint's rules alone: open (any wallet can hold it), issuer-approval (only wallets the issuer approved), paused, unknown (not read now)." },
            issuerCan: ref("IssuerCan"),
            rules: ref("Rules"),
            tracks: ref("Tracks"),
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
            tracks: ref("Tracks"),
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
