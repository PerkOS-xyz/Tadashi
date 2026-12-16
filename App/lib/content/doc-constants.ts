// Constants shared by every language of the docs: example requests, links, ids. Text lives in docs.ts (EN, ES) and docs-pt.ts (PT).
export const CONTACT_EMAIL = "contact@perkos.xyz";
export const SAMPLE_RECEIPT = "/r/a25a4a83ec70";
export const TRY_IT = "/s/NVDA?amount=500";
export const API_ORIGIN = "https://www.tadashi.app";
export const CODE_FIRST = `curl -H "Authorization: Bearer tds_your_key" \\
  "${API_ORIGIN}/api/v1/check?ticker=NVDA&amount=500"`;
export const CODE_CHECK = `{
  "ticker": "NVDA",
  "name": "Nvidia",
  "amountUsd": 500,
  "asOf": "2026-12-14T20:30:47.046Z",
  "cached": false,
  "market": "open",
  "lastClose": "2026-12-11T21:00:00.000Z",
  "estimatedClose": { "priceUsd": 127.59, "closeAt": "2026-12-11T21:00:00.000Z", "sampleSize": 3, "source": "tadashi" },
  "tokens": [
    {
      "mint": "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo",
      "symbol": "NVDAon",
      "issuer": "Ondo Finance",
      "canBuy": true,
      "reason": null,
      "issuerCan": { "freeze": true, "pause": true, "moveOutOfWallet": false },
      "rules": { "newHoldersStartFrozen": false, "transfersPaused": false, "transferHook": false },
      "tracks": { "sharesPerToken": 1, "balanceMultiplier": 1.0028 },
      "quote": { "shares": 3.9823, "costPerShareUsd": 125.56, "priceImpactPct": 0.03, "route": ["RFQ (jupiterz)"], "feeBps": 10 },
      "gapVsEstimatedClosePct": -1.6,
      "flags": []
    },
    {
      "mint": "6yqHep7MGiy3tTkQv54BkjiATGdVszWZCp36j1VPCsF3",
      "symbol": "NVDA",
      "issuer": "Securitize",
      "canBuy": false,
      "reason": "issuer-approval",
      "issuerCan": { "freeze": true, "pause": true, "moveOutOfWallet": true },
      "rules": { "newHoldersStartFrozen": true, "transfersPaused": false, "transferHook": false },
      "tracks": { "sharesPerToken": 1, "balanceMultiplier": null },
      "quote": null,
      "gapVsEstimatedClosePct": null,
      "flags": []
    }
  ],
  "lowest": { "symbol": "NVDAx", "issuer": "xStocks", "costPerShareUsd": 125.52, "gapVsEstimatedClosePct": -1.6 },
  "spreadUsd": 0.3,
  "answer": {
    "state": "ok",
    "verdict": "You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet.",
    "canBuy": "Yes: the ones from xStocks, Ondo and Backpack. The one from Securitize, no: issuer-approved wallets only. A normal purchase would fail.",
    "issuerCan": "All of them can freeze your tokens and pause transfers. xStocks, Backpack and Securitize can also move them out of your wallet; Ondo can't.",
    "price": "1.6% below the estimated close: about $8.11 of your $500, fees included. Among the 3 you can buy, the difference is cents."
  },
  "page": "${API_ORIGIN}/en/s/NVDA?amount=500"
}`;
export const CODE_TOKENS = `curl -H "Authorization: Bearer tds_your_key" "${API_ORIGIN}/api/v1/tokens?ticker=TSLA"

{
  "asOf": "2026-12-14T20:32:03.143Z",
  "stocks": 1,
  "count": 4,
  "unread": 0,
  "tokens": [
    {
      "mint": "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
      "symbol": "TSLAx",
      "issuer": "xStocks",
      "ticker": "TSLA",
      "stock": "Tesla",
      "access": "open",
      "issuerCan": { "freeze": true, "pause": true, "moveOutOfWallet": true },
      "rules": { "newHoldersStartFrozen": false, "transfersPaused": false, "transferHook": false },
      "tracks": { "sharesPerToken": 1, "balanceMultiplier": null }
    }
  ]
}`;
export const CODE_WALLET = `curl -H "Authorization: Bearer tds_your_key" \\
  "${API_ORIGIN}/api/v1/wallet/CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED"`;
export const CODE_CHANGES = `curl -H "Authorization: Bearer tds_your_key" "${API_ORIGIN}/api/v1/changes?ticker=NVDA&since=2026-12-01T00:00:00Z"

{
  "asOf": "2026-12-16T14:00:00.000Z",
  "watchingSince": "2026-12-15T10:23:00.000Z",
  "lastRead": "2026-12-16T13:23:00.000Z",
  "since": "2026-12-01T00:00:00.000Z",
  "count": 1,
  "changes": [
    { "at": "2026-12-16T09:23:00.000Z", "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", "ticker": "NVDA", "symbol": "NVDAx", "issuer": "xStocks", "field": "multiplier", "from": 1.0028, "to": 1.0035 }
  ]
}`;
export const CODE_USAGE = `curl -H "Authorization: Bearer tds_your_key" "${API_ORIGIN}/api/v1/usage"

{
  "plan": { "id": "starter", "name": "Starter", "callsPerMonth": {starter.monthRaw}, "callsPerMinute": {starter.minute} },
  "month": { "used": 1250, "remaining": {starter.left}, "resetsAt": "2027-01-01T00:00:00.000Z" },
  "days": [{ "day": "2026-12-14", "calls": 310 }]
}`;
export const CODE_PAY = `curl -H "Authorization: Bearer tds_your_key" "${API_ORIGIN}/api/v1/billing"

curl -X POST -H "Authorization: Bearer tds_your_key" -H "Content-Type: application/json" \\
  -d '{"plan": "starter"}' "${API_ORIGIN}/api/v1/billing/confirm"

{
  "credited": [{ "signature": "5h3K…", "amountUsd": {starter.priceRaw}, "months": 1 }],
  "unmatched": [],
  "plan": "starter",
  "paidUntil": "2027-01-13T20:30:00.000Z",
  "paidTimeOver": false,
  "message": "Starter is on until 2027-01-13T20:30:00.000Z."
}`;
export const CODE_ERROR = `{ "error": { "code": "rate-limited", "message": "Too many calls this minute for your plan. Wait and try again." } }`;
export const ASK_KEY = `mailto:${CONTACT_EMAIL}`;
export const OPENAPI_URL = `${API_ORIGIN}/api/v1/openapi.json`;
export const CODE_WEBHOOK = `curl -X PUT -H "Authorization: Bearer tds_your_key" -H "content-type: application/json" \\
  -d '{"url":"https://your-app.example.io/hooks/tadashi"}' "${API_ORIGIN}/api/v1/webhook"

{
  "webhook": { "url": "https://your-app.example.io/hooks/tadashi", "createdAt": "2026-12-16T14:00:00.000Z", "lastDelivery": null },
  "secret": "whsec_shown_only_this_once"
}`;
export const CODE_X402 = `import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { registerExactSvmScheme } from "@x402/svm/exact/client";

const client = new x402Client();
registerExactSvmScheme(client, { signer }); // your program's Solana wallet, with some USDC
const pay = wrapFetchWithPayment(fetch, client);

const res = await pay("${API_ORIGIN}/api/v1/check?ticker=NVDA&amount=500");
console.log(await res.json());`;
