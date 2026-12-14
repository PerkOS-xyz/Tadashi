// What a caller may ask for: the amounts a check accepts and what counts as a Solana address. Pure, so the page,
// the public routes and the paid API all validate the same way.

export const AMOUNTS = [50, 500, 5000] as const;
export const MIN_AMOUNT = 10;
export const MAX_AMOUNT = 100_000;

export const isSolanaAddress = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
