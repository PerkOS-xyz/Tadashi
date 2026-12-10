# Tadashi 正 · Stock Tokens

**Built by PerkOS** · Before you buy a tokenized stock on Solana, Tadashi tells you which version to buy, what it really costs for your amount, and leaves a receipt you can verify.

**Live:** https://www.tadashi.app (English and Spanish)

> Tadashi measures costs; it does not give financial advice. Buying through the app is not available to US persons.

![Compare screen](Docs/screens/2026-12-10-compare-nvda-es.jpg)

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
3. **Your dashboard** after connecting a wallet (Dynamic): your stock tokens valued now and against the last close, in a Basic view (one sentence per holding) or an Expert view (a table).
4. **Receipt.** The server recomputes the check, hashes it (SHA-256 over deterministic JSON), stores it and anchors the hash on Solana with a Memo transaction. Anyone can open `/r/<id>`, press **Verify in your browser**, and compare with the memo on chain.
5. **Buy** (outside the US). The server prepares an unsigned Jupiter swap (USDC to the chosen version); your wallet signs it. Tadashi never holds keys or funds. The buy is verified on chain before it goes into a receipt.

## How the "last close" is measured

There is no free stock-price source that allows showing prices in a public app, so Tadashi measures the close from the tokens themselves. While the market is open, arbitrage keeps them close to the real stock. The reference is the **median price of the most-traded tokenized versions at 4:00 pm ET** (CoinGecko history), computed once per close and kept. Tested against the official close, it lands within about 1% (on 4 Dec 2026, every token was within 0.4%). The app says how it's measured next to the number. The NYSE calendar (daylight saving time, holidays, early closes) is in `App/lib/market/nyse.ts`.

Tadashi also keeps its **own history**: every 5 minutes from 30 minutes before to 15 minutes after each close, a cron job saves the Jupiter price of all 36 tracked Solana versions.

## Data

| What | Source |
|---|---|
| Which tokens track each stock, issuer and mint | CoinGecko `GET /rwas/{id}?tokens=true` (seeded into `App/lib/registry/solana-versions.ts`) |
| Listed price and 24h volume of each version | CoinGecko `GET /coins/markets` |
| Price at the close (the reference) | CoinGecko `GET /coins/{id}/market_chart/range` |
| Cost for your amount, and the buy | Jupiter quote and swap API |
| Live prices for the close history | Jupiter Price API v3 |
| Mint controls, decimals, balances, buy verification | Solana mainnet JSON-RPC |
| Receipt anchor | Solana Memo program (devnet for now) |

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
  - `ANCHOR_SECRET_KEY` for anchoring receipts;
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
