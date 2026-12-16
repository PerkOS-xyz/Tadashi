import "server-only";
// /auth.md: how an AI agent registers with Tadashi by itself and gets a credential. Two ways, both real: its own wallet's
// signature (lib/api/self-serve.ts), or without a wallet, as a guest a person can adopt (lib/agents/identity.ts).
// The message is built by the same function the server checks, so the example can't drift from the code.
import { MCP_PATH, ORIGIN } from "@/lib/agents/discovery";
import { CLAIM_ENDPOINT, GRANT_ASSERTION, GRANT_CLAIM, IDENTITY_ENDPOINT, INTERVAL, TOKEN_ENDPOINT } from "@/lib/agents/identity";
import { keyMessage } from "@/lib/api/key-message";
import { GUEST_PLAN, PLANS } from "@/lib/api/plans";
import { PRICE_USD } from "@/lib/x402/price";

const FENCE = "`".repeat(3);
const block = (s: string, lang = "") => [FENCE + lang, s, FENCE].join("\n");

/** The message as lines of JavaScript: template strings where there is a value to fill in, plain strings elsewhere. */
const messageAsJs = () =>
  keyMessage("${address}", "${new Date().toISOString()}", false)
    .split("\n")
    .map((line) => "  " + (line.includes("${") ? "`" + line + "`" : JSON.stringify(line)) + ",")
    .join("\n");

const CODE = () => `const address = keypair.publicKey.toBase58();
const message = [
${messageAsJs()}
].join("\\n");
const signature = Buffer.from(nacl.sign.detached(new TextEncoder().encode(message), keypair.secretKey)).toString("base64");
const res = await fetch("${ORIGIN}/api/v1/keys", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ address, message, signature }),
});
const { key } = await res.json();`;

/** The same facts for a machine, with the names other services use for them. */
const SUMMARY = `audience: ai-agents
register_uri: ${IDENTITY_ENDPOINT}
wallet_register_uri: ${ORIGIN}/api/v1/keys
claim_uri: ${CLAIM_ENDPOINT}
token_endpoint: ${TOKEN_ENDPOINT}
registration_methods_supported: [anonymous, wallet_signature]
wallet_chains_supported: [solana]
credential_types_supported: [api_key]
bearer_methods_supported: [header]
human_approval_required: false
cost: free
pay_per_call: x402 v2, exact, solana, USDC, $${PRICE_USD}`;

export function authMd() {
  return `# Auth.md — Tadashi agent registration

For AI agents, and the people who run them. An agent can register by itself, at no cost, and use the Tadashi API and MCP
server right away. No email and no form.

## Summary

${block(SUMMARY, "yaml")}

Pick a way:

1. **You have a Solana wallet:** sign a message and get a key with ${PLANS.trial.perMonth} calls a month. One request.
2. **You don't:** register as anonymous and get a guest credential with ${GUEST_PLAN.perMonth} calls for a day. If a person adopts you with their
   wallet, you get ${PLANS.trial.perMonth} calls a month.
3. **You'd rather not register:** pay for each call, $${PRICE_USD} in USDC on Solana, with x402. See "Pay per call" below.

- **Audience:** AI agents and other programs that act for a person or a business.
- **Agent registration endpoints:** \`POST ${ORIGIN}/api/v1/keys\` with a wallet, \`POST ${IDENTITY_ENDPOINT}\` without one.
- **Supported registration methods:** wallet signature (ed25519, Solana) and anonymous with claim.
- **Discovery:** [protected resource](${ORIGIN}/.well-known/oauth-protected-resource), [authorization server](${ORIGIN}/.well-known/oauth-authorization-server)
- **Credential:** an API key, sent as \`Authorization: Bearer tds_…\`
- **Where the credential works:** ${ORIGIN}/api/v1 ([OpenAPI](${ORIGIN}/api/v1/openapi.json)) and the MCP server at ${ORIGIN}${MCP_PATH}

## Before you sign

If the wallet belongs to a person, ask them first. What is signed is a text message, not a transaction: it moves no
funds, approves nothing and costs nothing. Tadashi never asks for a private key or a secret phrase.

## Register an agent with its wallet

### 1. Build the message

Exactly this text, with your wallet's address and the current time (ISO 8601, UTC). Lines are joined with a line feed
and there is none at the end.

${block(keyMessage("{address}", "{time}", false))}

### 2. Sign it and send it within 5 minutes

Sign the UTF-8 bytes with the wallet's ed25519 key and send the 64-byte signature in base64.

${block(`POST ${ORIGIN}/api/v1/keys
Content-Type: application/json

{ "address": "…", "message": "…", "signature": "…" }`)}

### 3. Keep the key

${block(`200
{
  "key": "tds_…",
  "id": "k_1a2b3c4d",
  "plan": "trial",
  "callsPerMonth": ${PLANS.trial.perMonth},
  "callsPerMinute": ${PLANS.trial.perMinute},
  "replaced": false
}`)}

The key is shown once: Tadashi stores only its SHA-256. Keep it secret, on your side, never in a web page.

In code (Node.js, with @solana/web3.js and tweetnacl):

${block(CODE(), "js")}

## Register an agent without a wallet

### 1. Register

${block(`POST ${IDENTITY_ENDPOINT}
Content-Type: application/json

{ "type": "anonymous", "label": "The name your person knows you by" }`)}

The answer has \`registration_id\`, \`identity_assertion\`, \`claim_token\`, \`user_code\`, \`claim_url\`, \`expires_in\` and
\`interval\`. Keep \`identity_assertion\` and \`claim_token\` secret.

### 2. Get the guest credential

${block(`POST ${TOKEN_ENDPOINT}
Content-Type: application/x-www-form-urlencoded

grant_type=${GRANT_ASSERTION}&assertion={identity_assertion}`)}

\`access_token\` works for a day, with ${GUEST_PLAN.perMonth} calls in all and ${GUEST_PLAN.perMinute} a minute. Registering again to get more isn't allowed.

### 3. If your person wants to keep you

Give them \`claim_url\` and, apart, \`user_code\`. They open the link, type the code, see your name and sign a message with
their wallet. It moves no funds and gives you no access to the wallet. Meanwhile ask, no more often than every
${INTERVAL} seconds:

${block(`POST ${TOKEN_ENDPOINT}
Content-Type: application/x-www-form-urlencoded

grant_type=${GRANT_CLAIM}&claim_token={claim_token}`)}

\`400 authorization_pending\` means not yet, \`slow_down\` means ask less often, and \`expired_token\` means the day ended.
Once they sign, the answer is your key, with the Trial limits. It comes once: save it. The guest credential stops.

## Use the credential

${block(`GET ${ORIGIN}/api/v1/check?ticker=NVDA&amount=500
Authorization: Bearer tds_…`)}

The same header works for the MCP server. \`GET /api/v1/usage\` says how much of the month is used; it isn't counted.

## Pay per call, without a credential

Any x402 version 2 client can do it. Ask without a key:

${block(`GET ${ORIGIN}/api/v1/check?ticker=NVDA&amount=500`)}

The answer is \`402\`, with the terms in the \`PAYMENT-REQUIRED\` header: $${PRICE_USD} in USDC on Solana, scheme \`exact\`. Sign the
transfer and send the same request with the \`PAYMENT-SIGNATURE\` header. The data comes with a \`PAYMENT-RESPONSE\` header that
has the transaction. The network's fee is paid for you. If Tadashi can't answer, nothing is charged. If the connection
drops, send the same request with the same payment again within 10 minutes: you get the answer you paid for.

In MCP, the terms come in the tool's result and the payment goes in \`_meta["x402/payment"]\`.

If the wallet belongs to a person, ask them first: unlike registering, this one moves money.

## What the credential allows

Reading: checks, tokens and their rules, rule changes, and what a public wallet holds. It can't buy, sell, sign or move
anything, and it gives no access to the wallet that registered.

- Guest: free, ${GUEST_PLAN.perMonth} calls, for a day.
- Trial: free, ${PLANS.trial.perMonth} calls a month.
- Pay per call: $${PRICE_USD} in USDC for each call, without a key.
- Starter: $${PLANS.starter.priceUsd} a month. Pro: $${PLANS.pro.priceUsd} a month. Paid in USDC on Solana with \`POST /api/v1/billing\`, on the same key.

## Replace or revoke the credential

One key per wallet. To replace it, sign the same message with this second line and send \`"replace": true\`. The new key
keeps the plan and the usage, and the old one stops working within 30 seconds.

${block(keyMessage("{address}", "{time}", true).split("\n")[1])}

To have a key switched off without a new one, write to contact@perkos.xyz.

## Errors

- \`401 bad-signature\`: the text, the wallet or the signature don't match, or 5 minutes went by.
- \`409 key-exists\`: this wallet has a key. Replace it if you lost it.
- \`409 already-used\`: that signature was used. Sign a new message, with the time of now.
- \`429 daily-limit\`: too many new keys today from your network. Don't retry in a loop; try tomorrow.
- \`403 key-disabled\`: this wallet's key was switched off.

A Trial key doesn't expire. It can be switched off if it is used to get around the limits: ${ORIGIN}/en/terms
`;
}
