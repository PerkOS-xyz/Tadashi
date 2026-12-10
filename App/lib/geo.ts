import "server-only";
/**
 * Buying inside the app is only for people where the issuers sell these tokens. The country comes from the host's
 * edge header. Blocked: the US (PerkOS LLC is a US company) and the UK, Canada and Australia, where xStocks are not
 * offered. On the deployed site an unknown country is blocked too; locally there is no header.
 */
const BLOCKED = new Set(["US", "GB", "CA", "AU"]);

export function countryOf(headers: Headers): string | null {
  const raw = (headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : null;
}

export function buyBlocked(country: string | null): boolean {
  if (!country) return Boolean(process.env.VERCEL);
  return BLOCKED.has(country);
}
