import "server-only";
/** Buying inside the app is for people outside the US. The country comes from the host's edge header. */
export function countryOf(headers: Headers): string | null {
  const raw = (headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : null;
}
export const buyBlocked = (country: string | null) => country === "US";
