// The price of one call paid on its own with x402. One number for the server, the docs and the OpenAPI file. Pure.

/** Dollars per call (X402_PRICE_USD, between a tenth of a cent and 10 dollars). */
export const PRICE_USD = (() => { const n = Number(process.env.X402_PRICE_USD); return Number.isFinite(n) && n >= 0.001 && n <= 10 ? n : 0.01; })();
