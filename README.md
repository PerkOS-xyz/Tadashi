# Tadashi 正 · Stock Tokens

**Built by PerkOS** · Check a tokenized stock on Solana before you buy it: can a normal wallet buy it, what can the issuer do to it, and how much more are you paying than the estimated close. Each check can be sealed in a receipt anyone can verify.

**Live:** https://www.tadashi.app (English, Spanish, Brazilian Portuguese and Japanese)

> Tadashi reports facts and measures costs. It does not give financial advice or say which token to buy. Buying through the app is not available to US persons, or in the UK, Canada or Australia.

![Landing: one question, one button, one real fact read from Solana](Docs/screens/2026-12-14-landing-en.jpg)

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [How a check works](#how-a-check-works)
- [How the "last close" is measured](#how-the-last-close-is-measured)
- [Receipts](#receipts)
- [Buying (optional)](#buying-optional)
- [The API](#the-api)
- [How CoinGecko API is used](#how-coingecko-api-is-used)
- [How Solana is used](#how-solana-is-used)
- [Architecture](#architecture)
- [Run it](#run-it)
- [Tests](#tests)
- [What's new since Dec 1](#whats-new-since-dec-1)

## The problem

- **The same stock comes as several tokens.** Nvidia trades on Solana as NVDAx (xStocks), NVDAon (Ondo), and tokens from Backpack and Securitize. They are not the same thing.
- **Some can't be bought by a normal wallet.** One may have no route right now; another only lets wallets the issuer has approved hold it. The listed price doesn't tell you that.
- **The issuer keeps powers over the token.** Depending on the issuer, it can freeze your tokens, move them out of your wallet, or pause transfers. This is written in the token itself, but few people read it before buying.
- **Token prices drift from the stock** while the US market is closed.

Between tokens you can buy, the price difference is usually cents. So Tadashi's answer is not "which one is cheapest". It is what you can buy, what the issuer can do, and how far you are from the close.

## What it does

For a stock and an amount, Tadashi gives **one sentence and three facts**, in plain words:

> You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet.

| # | Fact | Where it comes from |
|---|---|---|
| 1 | **Can you buy it?** Which tokens a normal wallet can buy, and why not the others | The token's mint on Solana and a real Jupiter quote for your amount |
| 2 | **What can the issuer do?** Freeze your tokens, move them out of your wallet, pause transfers | The token's mint on Solana (Token-2022 extensions) |
| 3 | **How much more are you paying?** The all-in price against the estimated last close, in dollars of your amount | Jupiter quote and CoinGecko price history |

![The check for Nvidia at $500: the sentence, the three facts and one card per issuer](Docs/screens/2026-12-14-check-nvda-en.jpg)

Around that answer:

- **One card per issuer** ("the Ondo one", "the xStocks one") with facts as tags. No token is called "recommended". "Lowest total cost right now" only appears when the difference is more than a tie.
- **Tadashi's checks** (`App/lib/guard.ts`, Tadashi's own rules): do the tokens agree with each other (within 5%), does each live quote match its listed price (within 10%, which catches a stale price or a bad split), is there enough depth for the amount (price impact under 1%), and, while the market is open, is each token near the close. A token that fails is marked "Check before buying", with the reason.
- **What your amount changes:** the same tokens quoted at $50, $500 and $5,000, side by side. It loads when you ask for it, to keep the number of quotes per visit low.
- **A receipt** you can seal and share: see [Receipts](#receipts).
- **Sharing:** a card with one fact and no prices, and a ready-to-paste text for chat groups.
- **What you actually own with each token:** one closed card per issuer on the stock page (what the token legally is, vote, dividends, how to get out, who can't hold it), written from each issuer's own documents with the sources linked and the date they were read (`App/lib/issuers.ts`).
- **Aun, the voice guardian:** an "Ask Aun" button on every page. Tap the mic and ask out loud, in English, Spanish, Portuguese or Japanese: "check Nvidia at fifty dollars", "which one can't I buy?", "what can the issuer do?", "what am I paying?", "who holds the keys?", "did any rule change?", "what do I hold?". Aun knows the page you're on and your wallet, answers out loud and in text from the same reads the pages show (`App/lib/aun/`), and takes you to the right page. It never buys, sells or signs. With `ELEVENLABS_API_KEY` set, Aun listens with ElevenLabs Scribe realtime (the browser streams the microphone straight to ElevenLabs with a single-use token from Tadashi's server) and speaks with ElevenLabs Flash v2.5 (`ELEVENLABS_VOICE_ID` picks the voice); with `ANTHROPIC_API_KEY` set, Claude Haiku 5.5 understands free questions and calls Tadashi's reads as tools (`App/lib/aun/brain-claude.ts`), with rules that keep every fact from a tool and never buy or sign. Everything said, both sides, stays as text in the chat. Without those keys, or if a service fails, Aun falls back to the browser's own speech and to fixed rules (`App/lib/aun/answer.ts`). Cost with both on: about $0.016 per minute of conversation.
- **A token, or the share at a broker?** The same nine questions for both (what you have, where it is kept, account and ID, when it trades, smallest amount, vote, dividends, who can step in, if the provider fails), side by side and without a winner, under the issuer cards.
- **Changing the amount keeps the last answer on screen**, dimmed, with "asking Jupiter for the price with $X", until the new one is ready. On a first load, the rows say "done" as each read really finishes (the token rules, then the estimated close); the Jupiter row ends when the answer arrives.
- **Who holds the issuer's keys:** for each token, who can create new tokens, freeze, move tokens out of any wallet, pause and adjust balances: one single key, a Squads multisig (read from its account: how many must approve, of how many, and the waiting time), the issuer's program, or nobody. Read on Solana and kept for hours (`App/lib/key-holders.ts`); also in `GET /api/v1/tokens/{mint}` as `keyHolders`.
- **What changed in the rules:** Tadashi reads the rules of all 36 mints every hour and keeps a history (`App/lib/mint-watch.ts`). The stock page says whether any rule changed and since when Tadashi has been watching; the dashboard lists changes in the last 30 days for the tokens a wallet holds.
- **Simple by default:** the stock page shows the answer, the cards and the buy panel; "More data" adds the chart, Tadashi's data checks and the three-amount table. The choice is remembered.
- **A check of the tokens you already hold.** Connect a wallet, or paste any wallet address (nothing is connected or signed; what a wallet holds is public on Solana). You get one sentence, for example "You hold 3 stock tokens. On 2 of them, the issuer can move the tokens out of your wallet", then each token with what its issuer can do, its value now and its gap to the last close. Basic view (cards) or Expert view (a table).
- **Buying** the token you chose, from your own wallet: see [Buying](#buying-optional). It is optional.
- **An API** for wallets, bots and apps that want to run the check inside their own product: see [The API](#the-api).
- **Three plain pages:** [How it works](https://www.tadashi.app/en/how) (the check explained without jargon: what a tokenized stock is, what each fact means, what the issuer's powers are, what "estimated close" means), [Contact](https://www.tadashi.app/en/contact) and [Terms of use](https://www.tadashi.app/en/terms).

The check, the receipt and the dashboard are free. The app is in English, Spanish, Brazilian Portuguese and Japanese, and works on a phone.

![The share card of a stock: one fact, no prices](Docs/screens/2026-12-14-share-card-nvda-en.png)

## How a check works

Every check is computed on the server, from three sources, at the moment you ask.

```mermaid
flowchart TD
    A["You pick a stock and an amount<br/>for example Nvidia and $500"] --> B["Tadashi server"]
    B --> C["CoinGecko API<br/>which tokens exist, listed price,<br/>price at the 4:00 pm ET close"]
    B --> D["Solana RPC<br/>the rules written in each token's mint"]
    B --> E["Jupiter Swap API<br/>a real quote for your amount, per token"]
    C --> F["Classify each token"]
    D --> F
    E --> F
    F --> G["Tadashi's data checks"]
    G --> H["The answer:<br/>one sentence and three facts"]
    H --> I["Seal it<br/>receipt anchored on Solana"]
    H --> J["Share it<br/>card and chat text"]
    H --> K["Buy it, optional<br/>your wallet signs a Jupiter swap"]
```

### How each token is classified

A quote alone is not enough: if new holders start frozen or transfers are paused, a normal wallet can't receive the token even when a price exists. A quote that never arrived says nothing about the token, so it is never shown as "can't be bought". And a token whose rules could not be read is never counted as "can be bought".

```mermaid
flowchart TD
    S["One token of the stock"] --> Q0{"Could the token's rules<br/>be read on Solana?"}
    Q0 -- no --> R0["Unknown:<br/>rules not read right now.<br/>Never counted as buyable"]
    Q0 -- yes --> Q1{"Does the mint create<br/>new accounts frozen?"}
    Q1 -- yes --> R1["Can't buy:<br/>issuer-approved wallets only"]
    Q1 -- no --> Q2{"Are transfers paused?"}
    Q2 -- yes --> R2["Can't buy:<br/>transfers paused"]
    Q2 -- no --> Q3{"Did Jupiter answer?"}
    Q3 -- "no, it timed out" --> R3["Unknown:<br/>we couldn't get a quote.<br/>Shown apart, with Try again"]
    Q3 -- yes --> Q4{"Is there a route<br/>for this amount?"}
    Q4 -- no --> R4["Can't buy:<br/>no route on Jupiter right now"]
    Q4 -- yes --> R5["Can be bought:<br/>shares you get and<br/>all-in price per share"]
```

The reasons, as the app words them:

- **Issuer-approved wallets only:** the mint creates new token accounts frozen (Token-2022 `defaultAccountState: frozen`), so a normal purchase would fail.
- **Transfers paused** by the issuer.
- **No route on Jupiter** right now, not from a pool and not from a market maker.
- **No quote right now:** Jupiter didn't answer in time. This is not a fact about the token.
- **Rules not read right now:** no Solana node answered. Also not a fact about the token; it is shown apart, with "Try again".

**How much of the stock one token is.** Every issuer Tadashi covers designs its token to track one share, and each card says so, without pretending the token is the share ("1 token tracks the price of 1 NVDA share. It is not the share itself."). Issuers that reinvest dividends (or apply other adjustments, such as splits) scale every balance with a multiplier on the mint (Token-2022 `scaledUiAmountConfig`); Tadashi reads it and says how much balances have been adjusted since the token launched ("The issuer has adjusted balances +0.28% since the token launched (reinvested dividends or other adjustments)"). It is not what one holder received. A multiplier scheduled for later counts only once its time has come.

The code is in `App/lib/check.ts` (the check), `App/lib/summary.ts` (the sentence and the three facts, in both languages) and `App/lib/guard.ts` (the data checks).

## How the "last close" is measured

There is no free stock-price source that allows showing prices in a public app, so Tadashi measures the close from the tokens themselves. While the market is open, arbitrage keeps them close to the real stock. The reference is the **median price of the most-traded tokens at 4:00 pm ET** (CoinGecko history), computed once per close and kept.

```mermaid
flowchart LR
    A["Price of each token<br/>at 4:00 pm ET<br/>CoinGecko history"] --> B["Median of the<br/>most-traded tokens"]
    B --> C["Estimated close"]
    D["All-in price per share<br/>for your amount<br/>Jupiter quote"] --> E["Gap in percent and<br/>in dollars of your amount"]
    C --> E
```

- It is an **estimate**, and the app says so next to the number. It is not an official stock quote.
- Tested against the official close, it lands within about 1% (on 4 Dec 2026, every token was within 0.4%).
- The NYSE calendar (daylight saving time, holidays, early closes) and the start of overnight trading are in `App/lib/market/nyse.ts`.
- Tadashi also keeps its **own history**: every 5 minutes, from 30 minutes before to 15 minutes after each close, a cron job saves the Jupiter price of all 36 tracked tokens.

## Sharing

Every share image is drawn with HTML on the server when it is requested (`next/og`), so it carries the current answer, over a background made with OpenAI's image model for Tadashi (`App/assets/og`). The fonts are Shippori Mincho and Geist (SIL OFL 1.1, `App/assets/fonts`). Japanese images ask Google Fonts for Shippori Mincho cut to the characters they draw (`App/lib/og-font-ja.ts`).

- **X:** the post names @PerkOS_Tadashi and @PerkOS_Solana and always fits X's 280 characters with the link (`xText` in `App/lib/summary.ts`); the link opens a card with the stock's facts.
- **Instagram:** there is no web link to post on Instagram, so the Instagram button hands a 1080×1920 story image (`/api/story/{lang}/{ticker}`) to the phone's share sheet, where Instagram appears. On a computer it saves the image. The image is fetched when the share block comes into view, because Safari only lets a page share right after a tap.
- **WhatsApp:** a ready-to-paste text with the link.
- **A wallet's state:** the dashboard shares a story image of the tokens a wallet holds and what each issuer can do with them, with no amounts and no address (`/api/wallet-card/{lang}?owner=`); the shared link is the dashboard, not the wallet.

## Your wallet, every week

The dashboard reviews any wallet by its public address, without connecting it: the stock tokens it holds, what each issuer can do with them, and what each mint says right now (transfers paused, a transfer hook, the issuer's adjustment of balances). Holdings without a price right now stay visible as such. **"Remember this wallet in this browser"** keeps one reading on the device (nothing on the server, no account): the next time the dashboard opens that wallet by itself and shows **what changed since the last visit**: tokens that arrived or left, balances, the issuer's powers, pauses, transfer hooks and balance adjustments. Prices are shown only as context; a field that could not be read is never reported as a change (`App/lib/wallet-diff.ts`).

**Coming back every week.** A stock page has **"+ Follow"**: up to three stocks, kept in the browser, even without holding them. The dashboard's **"Your week"** puts the remembered wallet and the followed stocks in at most five lines: what the issuers changed this week, what the wallet holds and on how many tokens the issuer can move them out, and for each followed stock how many of its tokens a normal wallet can buy by their rules. It can be copied or sent on WhatsApp (`App/lib/weekly.ts`). With the Telegram bot on, **"Get alerts on Telegram"** links a chat: the bot writes when the hourly watch sees a rule change in what the person holds or follows, and sends the weekly summary every Monday at 12:00 UTC, before the US market opens. Only the chat, the stocks and the wallet are kept for it, and `/stop` ends it (`App/lib/telegram.ts`; set up with `scripts/telegram-setup.mjs`).

Two more questions the dashboard answers, with nothing to connect or sign:

- **"Can I still sell?"** A button on each holding asks Jupiter what selling all of it for USDC would give right now, with the price impact. Paused tokens say so. When the wallet shown is the one connected, the person can then **sell all of it or half** from there: a fresh price, the "not a US resident" declaration, their own signature, the result with its transaction. Same countries blocked and same fee as buying (`POST /api/sell`).
- **Movements, for an accountant:** a CSV of the wallet's buys, sells and transfers of the covered tokens, read from Solana (the latest 150 transactions): date, token, amount, the USD paid or received when the other side was USDC alone, and the network fee. No taxes are calculated (`App/lib/history.ts`).
- **"Is this the token I think it is?"** Paste a token's contract address. Tadashi says whether it is one of the 36 tokens it reads; if its name or symbol borrows one of those stocks, it shows the real ones with their addresses. A token not on the list is never called fake: Tadashi only says it can't tell anything about it (`App/lib/token-check.ts`).

## Receipts

A receipt keeps exactly what Tadashi showed, and when. It records the result; it doesn't guarantee the sources were right.

![A receipt: the answer, the facts and the fingerprint anchored on Solana mainnet](Docs/screens/2026-12-14-receipt-en.jpg)

```mermaid
sequenceDiagram
    actor U as You
    participant W as Browser
    participant S as Tadashi server
    participant R as Redis
    participant C as Solana Memo program
    U->>W: Seal and share this check
    W->>S: POST /api/receipts with ticker and amount
    S->>S: Recompute the check, never trusting numbers from the browser
    S->>S: Deterministic JSON, then SHA-256, which is the fingerprint
    S->>R: Store the receipt, written once
    S->>C: Memo transaction carrying the fingerprint
    S-->>W: Receipt id
    W-->>U: Receipt page with the answer, the facts and the fingerprint
    Note over U,C: Later, anyone can verify it
    U->>W: Verify in your browser
    W->>W: Hash the text shown and compare with the fingerprint
    W->>C: getTransaction on Solana nodes, not through Tadashi
    C-->>W: The memo with the same fingerprint
```

The browser asks several public Solana nodes at once, because some refuse requests that come from a browser. If none answers, Tadashi's server reads the transaction and the page says so; if nothing answers, the page says "not checked", never "not found".

The receipt page is `/r/{id}`. A live example on Solana mainnet: https://www.tadashi.app/en/r/a25a4a83ec70

## Buying (optional)

The buy panel puts what a buyer needs first, before any button: a Solana wallet, the amount in USDC on Solana, and a little SOL for the network fee, each read from the wallet with what is missing and how to get it. Then the purchase is reviewed with a fresh Jupiter price before the wallet opens, and four steps (fresh price, you sign, sent to Solana, receipt) move only on real events. A cancelled signature, a quote that didn't come, a result that couldn't be confirmed and a receipt that couldn't be made each have their own message. "Buy this one" on an issuer's card carries that token into the panel. In local development, `?demoWallet=<public address>` shows the panel as that wallet would see it, with a signature that is always cancelled.


Tadashi never holds keys or funds. The server prepares the swap; your wallet signs it.

```mermaid
sequenceDiagram
    actor U as You
    participant W as Your wallet
    participant S as Tadashi server
    participant J as Jupiter
    participant C as Solana
    U->>S: POST /api/buy with token, amount and wallet address
    S->>S: Country check and not-a-US-person declaration
    S->>J: Order from USDC to the token, with the referral fee
    J-->>S: Unsigned transaction
    S-->>W: Transaction to sign
    W-->>U: What you pay and what you get
    U->>W: Sign
    W->>S: POST /api/buy/execute with the signed transaction
    S->>J: Execute
    J->>C: The swap lands
    U->>S: POST /api/receipts with the buy
    S->>C: getTransaction to confirm the buy on chain
    S-->>U: Receipt that includes the buy
```

- **Fee:** buys through Tadashi carry a 0.5% fee, taken by Jupiter's referral program and included in the price shown before you sign.
- **Where:** blocked on the server for visitors from the US, the UK, Canada and Australia.

## The API

The same check as data, for products that show or sell stock tokens on Solana. It is the paid part of Tadashi; the web page stays free. Documentation and plans: [tadashi.app/en/developers](https://www.tadashi.app/en/developers). Machine-readable: [`/api/v1/openapi.json`](https://www.tadashi.app/api/v1/openapi.json).

```bash
curl -H "Authorization: Bearer tds_your_key" "https://www.tadashi.app/api/v1/check?ticker=NVDA&amount=500"
```

| Route | What it returns |
|---|---|
| `GET /api/v1/check?ticker=&amount=&lang=` | Every token of a stock: can a normal wallet buy it (and why not), what its issuer can do, a quote for that amount, the gap to the estimated close, Tadashi's data flags, and the answer in words (English, Spanish, Portuguese or Japanese) |
| `GET /api/v1/tokens` · `?ticker=` · `/{mint}` | The covered tokens with their rules read from the mint: who can hold them and what the issuer can do. No prices |
| `GET /api/v1/wallet/{address}` | The stock tokens an address holds, valued, with what the issuer can do to each |
| `GET /api/v1/changes?since=&ticker=&mint=` | Changes in the rules of the covered mints (pauses, issuer powers, transfer hooks, balance adjustments), from Tadashi's hourly reading, with when it started watching |
| `GET/PUT/POST/DELETE /api/v1/webhook` | Starter and Pro: one https address that gets a POST, signed with HMAC-SHA256, when the hourly watch sees a rule change. PUT sets it and returns its secret once, POST sends a test. Not counted |
| `GET /api/v1/usage` | The key's plan and the calls used this month and per day. Not counted |
| `GET /api/v1/billing` | How to pay for a plan: the treasury address, the price in USDC, the key's payment reference and a Solana Pay link per plan. Not counted |
| `POST /api/v1/billing/confirm` | `{ plan, signature? }` → reads the key's payments on Solana and switches the plan on. Not counted |

- **Built only from what Tadashi reads itself.** The token list is Tadashi's registry, the rules come from each mint on Solana, the price from a Jupiter quote, and the estimated close from the samples Tadashi takes at the NYSE close (`App/lib/api/close.ts`). No CoinGecko data is passed on; a unit test follows the imports of every API route to keep it that way.
- **Same rules as the page.** A test runs the page's check and the API's check on the same quotes and rules and compares the answers. One difference, on purpose: the API's quote leaves out Tadashi's buy fee, because the caller's users don't buy on tadashi.app.
- **Keys.** One per customer, `tds_` plus 40 hex characters. Only the SHA-256 of a key is stored. Keys are created, listed and switched off with `npm run api-keys` (`App/scripts/api-keys.mjs`); nothing in the web app can mint one.
- **Plans and limits** live in one table (`App/lib/api/plans.ts`) that the server, the docs page and the OpenAPI file all read: Trial (free, 500 calls a month, 10 a minute), Starter ($49 a month, 10,000 and 30), Pro ($149 a month, 100,000 and 120). Every answer carries the limits in its headers (`x-ratelimit-*`, `x-quota-*`).
- **Or pay per call, without a key (x402).** A program asks without a key and gets a `402` with the terms ($0.01 in USDC on Solana, `X402_PRICE_USD`); it signs the transfer, sends the same request again and gets the data. The order is: check the payment, work out the answer, settle on Solana, deliver. Nothing is charged for an answer Tadashi couldn't give, one payment pays for one call, and the same payment gets the same answer again for 10 minutes if the connection dropped. The MCP server takes the same payments in `_meta`. The facilitator that settles is behind an interface and is picked with `X402_FACILITATOR_URL` (`App/lib/x402/`).
- **What is counted.** One request is one call. A call refused by a limit, or one Tadashi could not answer (502, 503), is not counted against the month.
- **Paid in USDC on Solana, to Tadashi's treasury wallet.** One payment of the plan's price is 30 days; nothing renews by itself, and there is no card. Each key has its own payment reference (the Solana Pay way: one extra read-only account on the transfer), so the server can find the key's payments on chain without anyone claiming a transaction. On confirm, the server reads the finalized transaction, measures what the treasury received from its USDC balance before and after, and counts each transaction signature once. When the paid time ends, the key works with the Trial limits until the next payment. The treasury's address is public (`TREASURY_WALLET` in `App/lib/api/billing.ts`, which `TADASHI_TREASURY_WALLET` can override or set to `off`); its key is never on the server, and Tadashi never holds a customer's funds (`App/lib/api/pay.ts`, `App/lib/api/billing.ts`).
- **It can't starve the page.** A check for the same stock and amount is reused for 30 seconds, and new checks share a per-minute budget (`API_FRESH_PER_MINUTE`, default 20). Over it, the API answers `503 busy` with `retry-after` instead of using up the Jupiter capacity the web page needs.

```bash
npm run api-keys -- create --name "Acme Wallet" --plan starter   # prints the key once
npm run api-keys -- list
npm run api-keys -- disable k_1a2b3c4d
npm run api-keys -- payments                                     # every payment counted
npm run api-keys -- paid k_1a2b3c4d --plan starter --months 1 --signature <tx>   # a payment checked by hand
```

## What repeated visits cost

The page is free and open, so a program can open it thousands of times a day. That must not multiply the calls to Tadashi's sources:

- **One copy for the whole app.** Every read goes through a cache all server instances share (`App/lib/shared-cache.ts`): when a value is due, one request asks the source and the rest keep serving the last one.
- **A repeated or automatic visit gets the saved copy** (`App/lib/visitor.ts`): after 40 pages in ten minutes, or if the client says it is a program, prices come from a copy up to ten minutes old, and the page says when it was read. Nobody is turned away. Buying always asks for a new price.
- **A ceiling for everybody together** (`App/lib/rate.ts`): quotes, wallet reads and receipt anchors share rations, so visits from many addresses can't go past them.
- **A pause when a source refuses** (`App/lib/breaker.ts`): one caller every ten minutes tries again, not every visit.

Only a salted hash of an address is kept, and only while its window lasts. Programs that need fresh data have the API.

### Programs that read the pages

Nobody is blocked, and nobody reads without end for free. `App/proxy.ts` asks the door (`App/lib/door.ts`) before a page with data is rendered:

| Who | Free each day (UTC) | After that |
|---|---|---|
| A program | 100 pages | `402` with the x402 price. Paying at the page's own address, or sending an API key, gets what the API answers for that page |
| A person | 300 per browser | A page with one button. Vercel checks that a person's browser pressed it, and a signed pass gives another 300 |
| A search engine or an AI assistant that links back | 2,000 per address | `429` until tomorrow, never a price |

- The documentation is always free: it is where a program learns how to pay. Links the browser prepares in advance are not counted.
- A person never waits for the count. If it can't be kept, the page is served.
- The check on that button is a rule of the Vercel firewall, not code. It covers `/api/pass` alone: anywhere else it would stop the programs that can pay. On a new project: `vercel firewall rules add "Continue button: people only" --condition '{"type":"path","op":"eq","value":"/api/pass"}' --action challenge --yes && vercel firewall publish`
- What a visitor says it is can be false, so browsers have a limit too, and so does each connection (3,000) whatever names it uses.
- The routes behind the pages (`/api/market`, `/api/tokens`, `/api/stock/{rwaId}`, `/api/series`, `/api/flow`) answer Tadashi's pages only. Anyone else is sent to the API (`App/lib/access/own-pages.ts`).
- Each `402` of the API and the MCP server describes the call with x402's `bazaar` extension (`App/lib/x402/catalog.ts`), which is how the catalogs of paid services list it after a payment.
- The counting (`App/lib/access/door.ts`, `App/lib/access/pass.ts`) has no imports from the app, so other PerkOS products use the same files.

## How CoinGecko API is used

CoinGecko is where Tadashi learns which tokens exist for each stock and what they trade at. Every block that shows this data says "Data by CoinGecko API".

| Endpoint | What it drives in the app |
|---|---|
| `GET /rwas/{id}?tokens=true` | The list of tokens of each stock: issuer, CoinGecko id and Solana mint. It seeds `App/lib/registry/solana-versions.ts` (36 Solana tokens of 10 stocks) |
| `GET /coins/markets` | Listed price and 24h volume of each token. The listed price is also checked against the live quote (within 10%) |
| `GET /coins/{id}/market_chart/range` | The price of each token at 4:00 pm ET, used to measure the last close (see above) |
| `GET /rwas/{id}/market_chart` | The 1-day and 7-day charts of each stock on the landing page and the stock page |
| `GET /coins/{id}/market_chart` | The 1-day chart of a single token |
| `GET /onchain/networks/solana/tokens/{mint}/trades` | Live order flow: the latest real DEX trades of the tracked stock tokens on Solana |
| `GET /ping` | Health check (`/api/health`) |

All calls run on the server (`App/lib/adapters/coingecko.ts`, `App/lib/order-flow.ts`) with responses cached; the key never reaches the browser. The checks, the labels and the estimated close are Tadashi's own calculations, not CoinGecko ratings.

**When CoinGecko can't answer** (an outage, or a key that ran out), the check keeps working from Tadashi's own sources: the token list from its registry, each token's price from Jupiter, and the estimated close from the samples Tadashi takes at the NYSE close (`ownSnapshot` in `App/lib/snapshot.ts`). The stock list shows each stock at the median of its tokens on Jupiter, and the chart says it isn't available instead of waiting. Only the price history and the 24-hour moves need CoinGecko. `/api/health` then says `on-backup`, and reports a fault only if Tadashi's own prices stopped too.

## How Solana is used

| What | How |
|---|---|
| Cost for your amount | A real Jupiter quote (Swap API v2) from USDC to each token, so the price per share includes route and pool depth |
| Which tokens can be bought | The mint is read with `getAccountInfo` (Token-2022 extensions): frozen-by-default accounts, permanent delegate, pausable transfers. Reads try each configured node in turn and are only cached when a node answered |
| Buying | The server builds an unsigned Jupiter swap; the user's wallet (Dynamic) signs and sends it. Tadashi never holds keys or funds |
| Verifying a buy | `getTransaction` confirms the swap on chain before it goes into a receipt |
| Dashboard | `getTokenAccountsByOwner` (SPL and Token-2022) lists the stock tokens and USDC a wallet holds |
| Receipts | The SHA-256 hash of each check is written with the Memo program on **Solana mainnet**; `/r/<id>` links to the transaction and re-checks the hash in the browser |
| Close history | Jupiter Price API v3, every 5 minutes around each close, for all 36 tokens |

## Architecture

The app depends on its own interfaces (`App/lib/core/types.ts`). Each provider is an adapter in `App/lib/adapters/` and can be swapped without touching the screens.

```mermaid
flowchart LR
    subgraph APP["App: Next.js, server side"]
        UI["Screens<br/>landing, check, receipt, dashboard"] --> CORE["Core<br/>check, summary, guard, receipt"]
        CORE --> PORTS["Ports<br/>lib/core/types.ts"]
    end
    PORTS --> A1["CoinGecko adapter"]
    PORTS --> A2["Jupiter adapter"]
    PORTS --> A3["Solana RPC adapter"]
    PORTS --> A4["Redis adapter"]
    PORTS --> A5["Solana Memo adapter"]
    A1 --> X1["CoinGecko API"]
    A2 --> X2["Jupiter Swap and Price APIs"]
    A3 --> X3["Solana mainnet RPC"]
    A4 --> X4["Redis over HTTP"]
    A5 --> X5["Solana Memo program"]
```

| Port | Adapter today |
|---|---|
| `TokenizedStockSource` | CoinGecko |
| `SwapQuoteSource`, `SolanaPriceSource` | Jupiter |
| `MintInspector` | Solana RPC |
| `SnapshotStore`, `ReceiptStore` | Redis over HTTP (Upstash-compatible) |
| `Anchor` | Solana Memo |

Provider calls run on the server only (`import "server-only"`); keys never reach the browser.

## Repository

| Folder | What's in it |
|---|---|
| `App/` | The web app (Next.js 16, App Router, Tailwind 4) |
| `Contracts/` | Solana programs (receipts use the Memo program today) |
| `Docs/` | Mockups and screenshots |
| `Scripts/` | Research scripts (weekend premium) |
| `.github/workflows/` | Tests on every push, and a health check of the live site every 15 minutes |

In `App/lib/`, the pieces of a check: `check.ts` (quotes and rules per token), `summary.ts` (the sentence and the three facts), `guard.ts` (data checks), `receipt.ts` (hash and store), `market/nyse.ts` (calendar), `registry/solana-versions.ts` (the 36 tokens), `content/docs.ts` (the text of How it works, Contact, Terms and the API page, in both languages), `api/` (the paid API: plans, keys, the gate with its limits, the check built without market-data providers, the OpenAPI description).

## Run it

```bash
cd App
cp .env.example .env.local   # then fill in the values you have
npm install
npm run dev
```

Open http://localhost:3000.

- **Required:** `COINGECKO_API_KEY` (a Pro/Analyst key; the code calls `pro-api.coingecko.com`).
- **Optional:**
  - `KV_REST_API_URL` / `KV_REST_API_TOKEN` for receipts and the close history;
  - `NEXT_PUBLIC_DYNAMIC_ENV_ID` for wallet connect;
  - `ANCHOR_SECRET_KEY` and `ANCHOR_NETWORK` (`devnet` or `mainnet`) for anchoring receipts;
  - `JUPITER_API_KEY` for higher Jupiter rate limits;
  - `TADASHI_TREASURY_WALLET` to send the API plans' payments to another wallet than PerkOS's treasury, or `off` to switch paying from the API off;
  - `API_FRESH_PER_MINUTE` for how many new checks a minute the paid API may compute (default 20; raise it with a bigger Jupiter plan);
  - `TADASHI_REFERRAL_ACCOUNT` and `TADASHI_FEE_BPS` for the buy fee (no fee if unset);
  - `SOLANA_RPC_URL` for your own Solana RPC. Recommended for anything public: without it the app uses public nodes, which rate-limit.
  - `NEXT_PUBLIC_SOLANA_RPC_URL` for the node the visitor's browser asks (the Verify button and the wallet). It is visible to anyone, so use a separate key limited to your domain. Without it the browser asks public nodes, and the server reads the receipt if none answers.

Without the optional ones, the check still works; saving receipts and connecting a wallet are turned off.

### API

| Route | What it returns |
|---|---|
| `GET /api/stock/{rwaId}` | Solana tokens of a stock and the close reference (e.g. `/api/stock/nvidia`), for Tadashi's own pages; programs are sent to `/api/v1/check` |
| `GET /api/holdings?owner=<address>` | Stock tokens a wallet holds, valued, with what each issuer can do, plus its USDC |
| `POST /api/receipts` | `{ ticker, amount, trade? }` → a stored, hashed, anchored receipt. With a partner key (`x-tadashi-key`) it also returns a short summary, used by the X bot; free text is understood in English, Spanish, Portuguese and Japanese, and a wallet address in it returns that wallet's state (same summary shape, no receipt) with a link to the dashboard on that wallet |
| `POST /api/buy/execute` | Sends a swap your wallet has signed through Jupiter |
| `GET /api/health` | Status of every provider, the anchor wallet and the buy fee |
| `GET /api/anchor?sig=<signature>` | A receipt's anchor transaction read from Solana by the server (the Verify button's fallback) |
| `POST /api/buy` | An unsigned Jupiter swap for your wallet (blocked for US visitors) |
| `GET /api/token-check?mint=` | Is this contract one of the covered stock tokens, a token borrowing one's name, or not on the list |
| `POST /api/sell` | An unsigned Jupiter swap (stock token → USDC) for the holder's wallet (blocked for US visitors, with Tadashi's fee) |
| `GET /api/history?owner=&format=csv` | A wallet's movements in the covered tokens, as a CSV for an accountant |
| `GET /api/sell-quote?mint=&amount=` | What Jupiter would give in USDC for that amount right now (a quote; nothing is sent) |
| `GET /api/cron/close-snapshot` | The close-history job (needs `CRON_SECRET`) |
| `POST /api/aun` | Ask Aun: `{ text, lang, ticker?, amount?, owner?, history? }` → the answer and the page to go to |
| `GET /api/aun/config` | Which ears, voice and brain Aun uses (ElevenLabs/browser, Claude/rules) |
| `POST /api/aun/token` | A single-use ElevenLabs token for one realtime transcription session (3 min max) |
| `POST /api/aun/speak` | `{ text, lang }` → Aun's answer as streamed MP3 (ElevenLabs Flash v2.5) |
| `GET /api/weekly?lang=&owner=&tickers=` | The weekly summary of a wallet and up to three followed stocks |
| `GET/POST /api/alerts` | Whether Telegram alerts are on; a one-day link that opens the bot and links the chat |
| `POST /api/telegram/webhook` | Messages to the bot (only with Telegram's secret header): `/start <id>`, `/stop` |
| `GET /api/cron/weekly` | Mondays 12:00 UTC: the weekly summary to every Telegram subscriber (needs `CRON_SECRET`) |
| `GET /api/cron/mint-watch` | The hourly reading of every mint's rules (needs `CRON_SECRET`) |
| `GET /api/v1/…` | The paid API, with a key: see [The API](#the-api) |

## Tests

```bash
cd App
npm test            # unit tests: no network, providers are mocked
npm run typecheck   # Next route types, then tsc
npm run lint
npm run smoke       # read-only smoke test of the live site
```

**Unit tests** (`App/tests/`, Vitest) cover the logic of a check:

| File | What it proves |
|---|---|
| `check.test.ts` | Each token is classified correctly (buyable, approved wallets only, paused, no route, no quote, rules not read); a blocked token is never the "lowest", even with a lower quote; ties |
| `summary.test.ts` | The sentence and the three facts, in English and Spanish; a missing quote is never called "can't be bought"; no text recommends a token; receipts old and new; the sentence for a wallet's holdings |
| `guard.test.ts` | The data checks and their limits |
| `solana-rpc.test.ts` | Reads move on to the next node on a rate limit, and a failed read is never taken for "no rules" |
| `receipt.test.ts` | Deterministic JSON and the fingerprint, checked against Web Crypto (the Verify button) |
| `anchor-verify.test.ts` | The Verify button's read of Solana: several nodes at once, a refusal is never reported as "not on Solana", and neither is a public node that no longer keeps an older transaction: the server (full history) confirms it and the button says who read it |
| `nyse.test.ts` | Market hours, weekends, holidays, early closes, daylight saving time, overnight trading |
| `holdings.test.ts` | A wallet's tokens valued with the issuer's multiplier, with the issuer's powers; an unread mint is never "no powers" |
| `rules.test.ts` | Countries where buying is blocked, the fee range, free-text requests, the registry of 36 tokens |
| `receipt-summary.test.ts` | The one-line answer the X bot posts: the sentence of the check in both languages, within the length limit, never "lowest" or "best"; what it says when Jupiter doesn't answer |
| `docs.test.ts` | How it works, Contact, Terms and the API page: the same sections in both languages, the buy fee shown is the one the server runs with, the plans' prices and limits are the ones the server enforces, every API route is documented, the examples are valid JSON, no advice wording, every link goes to a real page |
| `wallet-diff.test.ts` | What changed in a wallet since the last visit: pauses, issuer powers, transfer hooks, balance adjustments, tokens that arrived or left, balances; never a change from an unread mint or from the price; what the browser keeps |
| `aun.test.ts` | What Aun understands out loud in four languages, amounts said in words ("fifty dollars", "quinientos", "50ドル"), the follow-up questions, never a buy order, help instead of a guess |
| `key-holders.test.ts` | A Squads multisig read from its bytes (approvals, members, waiting time), never another account read as one; each kind of holder said plainly in every language; powers grouped by holder, two single keys never merged |
| `mint-watch.test.ts` | The hourly reading of the rules: the first reading is a baseline, an unread mint is skipped (never a change), each field change in plain words, filters by date and token |
| `token-check.test.ts` | A covered token is recognised; a token borrowing a stock's name (even with invisible characters) gets the real ones; a token not on the list is never called fake; a wallet is not a token |
| `weekly.test.ts` | Following up to three stocks; the weekly summary puts issuer changes first, never passes five lines, never reads an unread mint as "no powers", is written in every language without advice; a Telegram alert only tells a subscriber about the mints they watch |
| `history.test.ts` | A wallet's movements: a USD price only when the other side was USDC alone, buys and sells against other tokens without a made-up price, transfers, failed and unrelated transactions skipped, a CSV a spreadsheet opens |
| `webhooks.test.ts` | Webhooks call only https addresses on public host names (no IPs, local names, private addresses or odd ports) and sign the raw body with HMAC-SHA256 |
| `issuers.test.ts` | Every issuer has the same five answers in every language, with https sources, and no advice or ranking words |
| `shares.test.ts` | "1 token tracks 1 share" and the dividends added to balances, from the mint's multiplier, in both languages and in the API |
| `without-coingecko.test.ts` | With CoinGecko down: the check is built from the registry, Jupiter's prices and Tadashi's own close; no close rather than a made-up one; the stock list priced from Jupiter; the chart gets no points instead of an error |
| `coingecko-health.test.ts` | CoinGecko down is a fault in the health check only when the backup prices stopped too |
| `api-billing.test.ts` | Paying for a plan in USDC: the payment reference of each key, the Solana Pay link, what the treasury received read from the balances before and after, whole payments only (a cent short is not a payment), 30 days per payment added to the time left, a payment is never counted twice, payments to another wallet, in another token, failed or with another key's reference are ignored, nothing changes when Solana doesn't answer, the Trial limits apply when the paid time is over |
| `api.test.ts` | The paid API: a call without a key or with a switched-off key is refused; the limits per minute and per month; refused and failed calls are not counted; each customer is counted apart; the estimated close from Tadashi's own samples (and no close rather than a wrong one); the API's check agrees with the page's check; an unread mint is never "no powers"; recent checks are reused and new ones share a budget; the OpenAPI file matches the routes; no API route imports a market-data provider |

**Smoke test** (`App/scripts/smoke.mjs`): against a running site, it checks the pages in each language (the landing in four, that a Portuguese or Japanese browser lands on /pt or /ja, a share card in Japanese; How it works, Contact, Terms and the API page), three live checks, the share cards, every API (including the token check and a sell quote), that the paid API is closed without a key (and, with `TADASHI_API_KEY` set, its real answers), and a real receipt end to end: the text shown hashes to the fingerprint, and the same fingerprint is in a Memo transaction read from a public Solana node.

```bash
node scripts/smoke.mjs                         # https://www.tadashi.app
node scripts/smoke.mjs http://localhost:3000   # a local server
node scripts/smoke.mjs --receipt               # also creates one real receipt and verifies it
```

**On every push**, GitHub Actions runs lint, types and the unit tests (`.github/workflows/test.yml`). A second workflow reads `/api/health` on the live site (`.github/workflows/health.yml`) and fails when anything is not ok, which notifies the account that last edited its schedule. It is set to run every 15 minutes, but GitHub runs scheduled workflows when it has room: in practice a few times a day. `/api/health` answers HTTP 503 when something is down, so any uptime monitor pointed at it gives faster alerts.

## What's next

- Receipts and pay-per-call access for the API.
- The X bot answering with the share card.

## What's new since Dec 1

Everything in this repository is new: Tadashi was started on 9 Dec 2026. Two small helpers, deterministic JSON for hashing and a per-client rate limit, are adapted from Miokuri, PerkOS's first Solana product, built by the same team in December 2026.

## License

MIT
