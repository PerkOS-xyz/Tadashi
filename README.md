# Tadashi 正 · Stock Tokens

**Built by PerkOS** · Before you buy a tokenized stock on Solana, Tadashi tells you which version to buy and what it really costs, and leaves a receipt you can verify.

**Live:** https://www.tadashi.app

> Tadashi calculates costs; it does not give financial advice. Buying through the app is not available to US persons.

## The problem

- **Many versions of the same stock.** Nvidia alone trades on Solana as several tokens from different issuers, each with its own liquidity and price.
- **Token prices drift from the real stock**, most of all when the US market is closed.
- **The real cost depends on your amount.** In thin pools, $500 costs more per share than the price you see.

## What it does

1. **Search** a stock by ticker or name.
2. **Compare** every tokenized version: premium or discount against the real stock, liquidity, issuer, type, and whether you can buy it from your country.
3. **Check your amount**: the all-in price per share and a plain verdict ("Good price", "Expensive right now", "見送り Wait for Monday").
4. **Receipt and buy**: each check is hashed (SHA-256) and anchored on Solana. Outside the US you can buy in the app through Jupiter, signed by your own wallet.

English and Spanish. Simple mode by default.

## Data

| What | Source |
|---|---|
| Stock tokens, issuers, pools, trades, price history | [CoinGecko API](https://www.coingecko.com/en/api) (onchain and RWA endpoints) |
| Real stock price | [Pyth](https://pyth.network) equity feeds |
| Cost for your amount, and the buy | [Jupiter](https://jup.ag) quote and swap |
| Receipts | Solana memo transactions |

Every number shows where it came from and when. If a number is missing, Tadashi says so instead of guessing.

## Repository

| Folder | What's in it |
|---|---|
| `App/` | The web app (Next.js) |
| `Contracts/` | Solana programs (receipts use the Memo program today) |
| `Docs/` | Mockups and notes |
| `Scripts/` | Research and data scripts |

## Run it

```bash
cd App
npm install
npm run dev
```

Open http://localhost:3000.

## What's new since Dec 1

Everything in this repository is new: Tadashi was started on 9 Dec 2026. It reuses ideas proven in Miokuri, PerkOS's first Solana product (receipts anchored on Solana, cost-first checks), but no code is copied from it.

## License

MIT
