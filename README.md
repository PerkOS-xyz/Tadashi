# Tadashi 正 · Stock Tokens

**Built by PerkOS** · Before you buy a tokenized stock on Solana, Tadashi tells you which version to buy, what it really costs for your amount, and leaves a receipt you can verify.

**Live:** https://www.tadashi.app (English and Spanish)

> Tadashi measures costs; it does not give financial advice. Buying through the app is not available to US persons.

![Landing](Docs/screens/2026-12-10b-landing-market-en.jpg)

## The problem

- **Many versions of the same stock.** Nvidia trades on Solana as NVDAx (xStocks), NVDAon (Ondo), and versions from Backpack and Securitize, each with its own price and market.
- **The listed price is not what you pay.** Some versions have no route on Solana's main exchange; others can only be held by wallets the issuer approves. The listed price doesn't tell you that.
- **Token prices drift from the real stock** while the US market is closed. Last weekend (5 to 7 Dec 2026) MSTR's token ranged from 14% below to 4.6% above Friday's close.

## What it does

1. **Search** a stock by ticker or name. The landing page shows whether the US market is open and, for 10 stocks, the cheapest Solana version and its gap to the last close.
2. **Compare at your amount** ($50, $500, $5,000 or any amount). For each Solana version: shares you'd get and the **all-in price per share** from a real Jupiter quote, and the gap to the last close. Versions that can't be bought are marked with the reason:
   - **Not on Jupiter:** no route right now.
   - **Issuer-approved wallets only:** the mint creates new token accounts frozen (Token-2022 `defaultAccountState: frozen`), so a normal purchase would fail.
   - **Transfers paused** by the issuer.

   Details show what each issuer can do with the token (freeze it, move it out of any wallet, pause transfers), read from the mint on Solana.

   **Tadashi's checks** run on every comparison (`App/lib/guard.ts`, Tadashi's own rules): do the versions agree with each other (within 5%), does each live quote match its listed price (within 10%, which catches a stale price or a bad split), is there enough depth for the amount (price impact under 1%), and, while the market is open, is each version near the close. A version that fails is marked "Check before buying", with the reason. The checks go into the receipt.

   **What your amount changes:** the same versions quoted at $50, $500 and $5,000, side by side, showing whether the lowest-cost version changes with the size of the buy.
3. **Your dashboard** after connecting a wallet (Dynamic): your stock tokens valued now and against the last close, in a Basic view (one sentence per holding) or an Expert view (a table).
4. **Receipt.** The server recomputes the check, hashes it (SHA-256 over deterministic JSON), stores it and anchors the hash on Solana with a Memo transaction. Anyone can open `/r/<id>`, press **Verify in your browser**, and compare with the memo on chain.
5. **Buy** (outside the US). The server prepares an unsigned Jupiter swap (USDC to the chosen version); your wallet signs it. Tadashi never holds keys or funds. The buy is verified on chain before it goes into a receipt.

## How the "last close" is measured

There is no free stock-price source that allows showing prices in a public app, so Tadashi measures the close from the tokens themselves. While the market is open, arbitrage keeps them close to the real stock. The reference is the **median price of the most-traded tokenized versions at 4:00 pm ET** (CoinGecko history), computed once per close and kept. Tested against the official close, it lands within about 1% (on 4 Dec 2026, every token was within 0.4%). The app says how it's measured next to the number. The NYSE calendar (daylight saving time, holidays, early closes) is in `App/lib/market/nyse.ts`.

Tadashi also keeps its **own history**: every 5 minutes from 30 minutes before to 15 minutes after each close, a cron job saves the Jupiter price of all 36 tracked Solana versions.

## How CoinGecko API is used

CoinGecko is where Tadashi learns which tokens exist for each stock and what they trade at. Every screen with a price says "CoinGecko" next to the data.

| Endpoint | What it drives in the app |
|---|---|
| `GET /rwas/{id}?tokens=true` | The list of tokenized versions of each stock: issuer, CoinGecko id and Solana mint. It seeds `App/lib/registry/solana-versions.ts` (36 Solana versions of 10 stocks) |
| `GET /coins/markets` | Listed price and 24h volume of each version in the comparison, and the "most traded" marker |
| `GET /coins/{id}/market_chart/range` | The price of each version at 4:00 pm ET, used to measure the last close (see above) |
| `GET /rwas/{id}/market_chart` | The 1-day and 7-day charts of each stock on the landing page and the stock page |
| `GET /coins/{id}/market_chart` | The 1-day chart of a single version |
| `GET /onchain/networks/solana/tokens/{mint}/trades` | Live order flow: the latest real DEX trades of the tracked stock tokens on Solana |
| `GET /ping` | Health check (`/api/health`) |

All calls run on the server (`App/lib/adapters/coingecko.ts`, `App/lib/order-flow.ts`) with responses cached; the key never reaches the browser. The "cheapest version" and gap labels are Tadashi's own calculations, not CoinGecko ratings.

## How Solana is used

| What | How |
|---|---|
| Cost for your amount | A real Jupiter quote (Swap API v2) from USDC to each version, so the price per share includes route and pool depth |
| Which versions can be bought | The mint is read with `getAccountInfo` (Token-2022 extensions): frozen-by-default accounts, permanent delegate, pausable transfers |
| Buying | The server builds an unsigned Jupiter swap; the user's wallet (Dynamic) signs and sends it. Tadashi never holds keys or funds |
| Verifying a buy | `getTransaction` confirms the swap on chain before it goes into a receipt |
| Dashboard | `getTokenAccountsByOwner` (SPL and Token-2022) lists the stock tokens and USDC a wallet holds |
| Receipts | The SHA-256 hash of each check is written with the Memo program on **Solana mainnet**; `/r/<id>` links to the transaction and re-checks the hash in the browser |
| Close history | Jupiter Price API v3, every 5 minutes around each close, for all 36 versions |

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
| `GET /api/stock/{rwaId}` | Solana versions of a stock and the close reference (e.g. `/api/stock/nvidia`) |
| `GET /api/holdings?owner=<address>` | Stock tokens a wallet holds, valued, plus its USDC |
| `POST /api/receipts` | `{ ticker, amount, trade? }` → a stored, hashed, anchored receipt |
| `POST /api/buy` | An unsigned Jupiter swap for your wallet (blocked for US visitors) |
| `GET /api/cron/close-snapshot` | The close-history job (needs `CRON_SECRET`) |

## What's new since Dec 1

Everything in this repository is new: Tadashi was started on 9 Dec 2026. Two small helpers, deterministic JSON for hashing and a per-client rate limit, are adapted from Miokuri, PerkOS's first Solana product, built by the same team in December 2026.

## License

MIT
