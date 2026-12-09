// Solana versions of each tracked stock: issuer, symbol and mint.
// Seeded on 2026-12-09 from CoinGecko /rwas/{id}?tokens=true. To verify against each
// issuer's official list; this file is ours so Tadashi does not depend on one data provider.

export interface RegistryVersion { issuer: string; symbol: string; mint: string; coingeckoId: string }
export interface RegistryStock { ticker: string; rwaId: string; name: string; versions: RegistryVersion[] }

export const SOLANA_STOCKS: RegistryStock[] = [
  {
    "ticker": "NVDA",
    "rwaId": "nvidia",
    "name": "Nvidia",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "NVDAX",
        "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
        "coingeckoId": "nvidia-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "NVDAON",
        "mint": "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo",
        "coingeckoId": "nvidia-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "NVDA",
        "mint": "NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv",
        "coingeckoId": "nvidia-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "NVDA",
        "mint": "6yqHep7MGiy3tTkQv54BkjiATGdVszWZCp36j1VPCsF3",
        "coingeckoId": "nvdia-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "TSLA",
    "rwaId": "tesla",
    "name": "Tesla",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "TSLAX",
        "mint": "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
        "coingeckoId": "tesla-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "TSLAON",
        "mint": "KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo",
        "coingeckoId": "tesla-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "TSLA",
        "mint": "TSLAqBbv4CNCnzWFeB7LmydAyEiNMJtve7DYKLpdK4S",
        "coingeckoId": "tesla-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "TSLA",
        "mint": "HMgreFGFGZswE8L2zF2hNeWaSunwFAV93gWiTB9tjFUv",
        "coingeckoId": "tesla-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "AAPL",
    "rwaId": "apple",
    "name": "Apple",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "AAPLX",
        "mint": "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
        "coingeckoId": "apple-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "AAPLON",
        "mint": "123mYEnRLM2LLYsJW3K6oyYh8uP1fngj732iG638ondo",
        "coingeckoId": "apple-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "AAPL",
        "mint": "AAPLEDt8RpzPgXyhvFzkMBofvFSQw9gpeMCoUdPdLnB8",
        "coingeckoId": "apple-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "AAPL",
        "mint": "3J7XcwApkHKUKnNL6bbrA5pmFhCKZ3RB9VG63aAukBzD",
        "coingeckoId": "apple-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "SPY",
    "rwaId": "spdr-s-p-500-etf-trust",
    "name": "SPDR S&P 500 ETF Trust",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "SPYX",
        "mint": "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
        "coingeckoId": "sp500-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "SPYON",
        "mint": "k18WJUULWheRkSpSquYGdNNmtuE2Vbw1hpuUi92ondo",
        "coingeckoId": "spdr-s-p-500-etf-ondo-tokenized-etf"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "SPY",
        "mint": "SPYBo66VJPFjh1pXMb9Le53kDYWTK1zzYVDeVRWtsbi",
        "coingeckoId": "state-street-spdr-s-p-500-etf-trust-backpack-securities"
      }
    ]
  },
  {
    "ticker": "COIN",
    "rwaId": "coinbase",
    "name": "Coinbase",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "COINX",
        "mint": "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu",
        "coingeckoId": "coinbase-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "COINON",
        "mint": "5u6KDiNJXxX4rGMfYT4BApZQC5CuDNrG6MHkwp1ondo",
        "coingeckoId": "coinbase-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "COIN",
        "mint": "CoiNzDC8qN2NiBy4ExBPHyVRFNq8J3Pvubq4HurSiVNq",
        "coingeckoId": "coinbase-global-backpack-securities"
      }
    ]
  },
  {
    "ticker": "MSTR",
    "rwaId": "microstrategy",
    "name": "Strategy",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "MSTRX",
        "mint": "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
        "coingeckoId": "microstrategy-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "MSTRON",
        "mint": "FSz4ouiqXpHuGPcpacZfTzbMjScoj5FfzHkiyu2ondo",
        "coingeckoId": "microstrategy-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "MSTR",
        "mint": "MSTRdWXMeZxdE8osAQy3fA4rvTY5rgummDSMEx6U7Nz",
        "coingeckoId": "strategy-backpack-securities"
      }
    ]
  },
  {
    "ticker": "GOOGL",
    "rwaId": "alphabet-class-a",
    "name": "Alphabet Class A",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "GOOGLX",
        "mint": "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
        "coingeckoId": "alphabet-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "GOOGLON",
        "mint": "bbahNA5vT9WJeYft8tALrH1LXWffjwqVoUbqYa1ondo",
        "coingeckoId": "alphabet-class-a-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "GOOGL",
        "mint": "GooGLMvZtJZXHdNZy95RUrAMCCKxV6ghK3qE5ddBgVm5",
        "coingeckoId": "alphabet-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "GOOGL",
        "mint": "2qXFRgxeYUkc19JBAzRvZZReAhVTWFd31m9qM2C3a2GK",
        "coingeckoId": "alphabet-class-a-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "AMZN",
    "rwaId": "amazon",
    "name": "Amazon",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "AMZNX",
        "mint": "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg",
        "coingeckoId": "amazon-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "AMZNON",
        "mint": "14Tqdo8V1FhzKsE3W2pFsZCzYPQxxupXRcqw9jv6ondo",
        "coingeckoId": "amazon-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "AMZN",
        "mint": "AMZNw7cwU9L9c7ewZXxTws2PwQYxBGm2Rxg3FLDBJz9B",
        "coingeckoId": "amazon-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "AMZN",
        "mint": "8kVtvtb8cj512xeweEchkNVUccvcXq2Yo7CvDPZpytBP",
        "coingeckoId": "amazon-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "META",
    "rwaId": "meta-platforms",
    "name": "Meta Platforms",
    "versions": [
      {
        "issuer": "Ondo Finance",
        "symbol": "METAON",
        "mint": "fDxs5y12E7x7jBwCKBXGqt71uJmCWsAQ3Srkte6ondo",
        "coingeckoId": "meta-platforms-ondo-tokenized-stock"
      },
      {
        "issuer": "xStocks",
        "symbol": "METAX",
        "mint": "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
        "coingeckoId": "meta-xstock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "META",
        "mint": "METAaH6MMZZgy2CTEJq3QdNi7AFVTV3NxHFBfFgLEDd",
        "coingeckoId": "meta-platforms-backpack-securities"
      },
      {
        "issuer": "Securitize",
        "symbol": "META",
        "mint": "3jVWyof7Ks14Kpd4GmKk6c8ktErxPMEwD9XR2VfJKeu1",
        "coingeckoId": "meta-platforms-securitize-tokenized-stock"
      }
    ]
  },
  {
    "ticker": "HOOD",
    "rwaId": "robinhood-markets",
    "name": "Robinhood Markets",
    "versions": [
      {
        "issuer": "xStocks",
        "symbol": "HOODX",
        "mint": "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg",
        "coingeckoId": "robinhood-xstock"
      },
      {
        "issuer": "Ondo Finance",
        "symbol": "HOODON",
        "mint": "BVdXGvmgi6A9oAiwWvBvP76fyTqcCNRJMM7zMN6ondo",
        "coingeckoId": "robinhood-markets-ondo-tokenized-stock"
      },
      {
        "issuer": "Backpack Securities",
        "symbol": "HOOD",
        "mint": "HooDYv5RewLRiMLnEVq3VJqdqxhuE6c5eYvqejMC3e9A",
        "coingeckoId": "robinhood-markets-backpack-securities"
      }
    ]
  }
];
