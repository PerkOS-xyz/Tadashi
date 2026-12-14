# Tadashi 正 · Stock Tokens

**Built by PerkOS** · Check a tokenized stock on Solana before you buy it: can a normal wallet buy it, what can the issuer do to it, and how much more are you paying than the estimated close. Each check can be sealed in a receipt anyone can verify.

**Live:** https://www.tadashi.app (English and Spanish)

> Tadashi reports facts and measures costs; it does not give financial advice or say which token to buy. Buying through the app is not available to US persons, or in the UK, Canada or Australia.

![Landing](Docs/screens/2026-12-10b-landing-market-en.jpg)

## The problem

- **The same stock comes as several tokens.** Nvidia trades on Solana as NVDAx (xStocks), NVDAon (Ondo), and tokens from Backpack and Securitize. They are not the same thing.
- **Some can't be bought by a normal wallet.** One has no route right now; another only lets wallets the issuer has approved hold it. The listed price doesn't tell you that.
- **The issuer keeps powers over the token.** Depending on the issuer, it can freeze your tokens, move them out of your wallet, or pause transfers. This is written in the token itself, but nobody reads it before buying.
- **Token prices drift from the stock** while the US market is closed.

Between tokens you can buy, the price difference is usually cents. So Tadashi's answer is not "which one is cheapest": it is what you can buy, what the issuer can do, and how far you are from the close.

## What it does

1. **Search** a stock by ticker or name, or tap the example on the landing page.
2. **The check, for your amount** ($50, $500, $5,000 or any amount): one sentence and three facts, in plain words.
   1. **Can you buy it?** Which tokens a normal wallet can buy, from a real Jupiter quote. The others carry the reason:
      - **No route on Jupiter** right now.
      - **Issuer-approved wallets only:** the mint creates new token accounts frozen (Token-2022 `defaultAccountState: frozen`), so a normal purchase would fail.
      - **Transfers paused** by the issuer.
      - **No quote arrived** (Jupiter timed out). This is shown as "we couldn't get a quote", never as "can't be bought".
   2. **What can the issuer do?** Freeze, move tokens out of any wallet (permanent delegate), pause transfers: read from the mint on Solana, per issuer.
   3. **How much more are you paying?** The all-in price per share against the estimated last close, in dollars of your amount, with the market status and when overnight trading starts.

   Below the answer, one card per issuer ("the Ondo one", "the xStocks one") with facts as tags. No token is called "recommended"; "lowest total cost right now" only appears when the difference is more than a tie.

   **Tadashi's checks** also run on every check (`App/lib/guard.ts`, Tadashi's own rules): do the tokens agree with each other (within 5%), does each live quote match its listed price (within 10%, which catches a stale price or a bad split), is there enough depth for the amount (price impact under 1%), and, while the market is open, is each token near the close. A token that fails is marked "Check before buying", with the reason. The checks go into the receipt.

   **What your amount changes:** the same tokens quoted at $50, $500 and $5,000, side by side.
3. **Your dashboard** after connecting a wallet (Dynamic): your stock tokens valued now and against the last close, in a Basic view (one sentence per holding) or an Expert view (a table).
4. **Receipt.** The server recomputes the check, hashes it (SHA-256 over deterministic JSON), stores it and anchors the hash on Solana with a Memo transaction. Anyone can open `/r/<id>`, press **Verify in your browser**, and compare with the memo on chain.
5. **Buy** (outside the US). The server prepares an unsigned Jupiter swap (USDC to the chosen token); your wallet signs it. Tadashi never holds keys or funds. The buy is verified on chain before it goes into a receipt. Buying is optional: the check, the receipt and the dashboard are free.

## How the "last close" is measured

There is no free stock-price source that allows showing prices in a public app, so Tadashi measures the close from the tokens themselves. While the market is open, arbitrage keeps them close to the real stock. The reference is the **median price of the most-traded tokens at 4:00 pm ET** (CoinGecko history), computed once per close and kept. Tested against the official close, it lands within about 1% (on 4 Dec 2026, every token was within 0.4%). The app says how it's measured next to the number. The NYSE calendar (daylight saving time, holidays, early closes) is in `App/lib/market/nyse.ts`.

Tadashi also keeps its **own history**: every 5 minutes from 30 minutes before to 15 minutes after each close, a cron job saves the Jupiter price of all 36 tracked Solana tokens.

## How CoinGecko API is used

CoinGecko is where Tadashi learns which tokens exist for each stock and what they trade at. Every screen with a price says "CoinGecko" next to the data.

| Endpoint | What it drives in the app |
|---|---|
| `GET /rwas/{id}?tokens=true` | The list of tokens of each stock: issuer, CoinGecko id and Solana mint. It seeds `App/lib/registry/solana-tokens.ts` (36 Solana tokens of 10 stocks) |
| `GET /coins/markets` | Listed price and 24h volume of each token in the comparison, and the "most traded" marker |
| `GET /coins/{id}/market_chart/range` | The price of each token at 4:00 pm ET, used to measure the last close (see above) |
| `GET /rwas/{id}/market_chart` | The 1-day and 7-day charts of each stock on the landing page and the stock page |
| `GET /coins/{id}/market_chart` | The 1-day chart of a single token |
| `GET /onchain/networks/solana/tokens/{mint}/trades` | Live order flow: the latest real DEX trades of the tracked stock tokens on Solana |
| `GET /ping` | Health check (`/api/health`) |

All calls run on the server (`App/lib/adapters/coingecko.ts`, `App/lib/order-flow.ts`) with responses cached; the key never reaches the browser. The "cheapest token" and gap labels are Tadashi's own calculations, not CoinGecko ratings.

## How Solana is used

| What | How |
|---|---|
| Cost for your amount | A real Jupiter quote (Swap API v2) from USDC to each token, so the price per share includes route and pool depth |
| Which tokens can be bought | The mint is read with `getAccountInfo` (Token-2022 extensions): frozen-by-default accounts, permanent delegate, pausable transfers |
| Buying | The server builds an unsigned Jupiter swap; the user's wallet (Dynamic) signs and sends it. Tadashi never holds keys or funds |
| Verifying a buy | `getTransaction` confirms the swap on chain before it goes into a receipt |
| Dashboard | `getTokenAccountsByOwner` (SPL and Token-2022) lists the stock tokens and USDC a wallet holds |
| Receipts | The SHA-256 hash of each check is written with the Memo program on **Solana mainnet**; `/r/<id>` links to the transaction and re-checks the hash in the browser |
| Close history | Jupiter Price API v3, every 5 minutes around each close, for all 36 tokens |

**Fee.** Buys through Tadashi carry a 0.5% fee, taken by Jupiter's referral program and included in the price shown before you sign. Comparing, receipts and the dashboard are free.

## Architecture

The app depends on its own interfaces (`App/lib/core/types.ts`); each provider is an adapter in `App/lib/adapters/` and can be swapped without touching the screens:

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
  - `TADASHI_REFERRAL_ACCOUNT` and `TADASHI_FEE_BPS` for the buy fee (no fee if unset);
  - `SOLANA_RPC_URL` for your own RPC.

Without the optional ones, comparing still works; saving receipts and connecting a wallet are turned off.

### API

| Route | What it returns |
|---|---|
| `GET /api/stock/{rwaId}` | Solana tokens of a stock and the close reference (e.g. `/api/stock/nvidia`) |
| `GET /api/holdings?owner=<address>` | Stock tokens a wallet holds, valued, plus its USDC |
| `POST /api/receipts` | `{ ticker, amount, trade? }` → a stored, hashed, anchored receipt |
| `POST /api/buy` | An unsigned Jupiter swap for your wallet (blocked for US visitors) |
| `GET /api/cron/close-snapshot` | The close-history job (needs `CRON_SECRET`) |

## What's new since Dec 1

Everything in this repository is new: Tadashi was started on 9 Dec 2026. Two small helpers, deterministic JSON for hashing and a per-client rate limit, are adapted from Miokuri, PerkOS's first Solana product, built by the same team in December 2026.

## License

MIT
