# Contracts

Solana programs for Tadashi.

**Today:** no custom program. Each check's receipt is anchored with Solana's standard [Memo program](https://spl.solana.com/memo): the memo carries the SHA-256 of the check, and anyone can re-hash the check and compare.

**Planned (only if needed):** a small Anchor program that stores receipt roots in an account per user, so a wallet's checks can be listed onchain without an indexer.
