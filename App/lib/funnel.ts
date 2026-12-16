// The steps of a visit we count, in order. Shared by the browser (components/track.tsx) and the server (/api/event).
// No cookies, no wallet addresses, no IPs: each step is a daily counter, split by where the visit came from.
export const FUNNEL_EVENTS = [
  "visit_home",
  "visit_stock",
  "visit_dashboard",
  "visit_receipt",
  "visit_how",
  "visit_api",
  "receipt_made",
  "wallet_connected",
  "buy_started",
  "buy_done",
  "sell_started",
  "sell_done",
  "share_x",
  "share_link",
  "share_native",
  "share_wa",
  "share_ig",
  "wallet_saved",
  "wallet_return",
  "follow_stock",
  "weekly_copied",
  "alerts_started",
  "aun_asked",
  "aun_signed_in",
  "api_key_taken",
  "agent_adopted",
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export const isFunnelEvent = (e: unknown): e is FunnelEvent => typeof e === "string" && (FUNNEL_EVENTS as readonly string[]).includes(e);

/** Where a visit came from: ?s= or ?utm_source= first, then the referring site, else "direct". */
export function sourceOf(search: string, referrer: string): string {
  const q = new URLSearchParams(search);
  const tagged = (q.get("s") ?? q.get("utm_source") ?? "").toLowerCase();
  if (/^[a-z0-9_-]{1,20}$/.test(tagged)) return tagged;
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.replace(/^www\./, "") : ""; } catch { host = ""; }
  if (!host || host.endsWith("tadashi.app")) return "direct";
  if (host === "t.co" || host === "x.com" || host === "twitter.com") return "x";
  if (host.includes("google.")) return "google";
  if (host.includes("bing.") || host.includes("duckduckgo.")) return "search";
  if (host.includes("whatsapp")) return "whatsapp";
  if (host.includes("t.me") || host.includes("telegram")) return "telegram";
  if (host.includes("facebook") || host.includes("instagram") || host === "l.facebook.com") return "meta";
  if (host.includes("linkedin") || host === "lnkd.in") return "linkedin";
  if (host.includes("reddit")) return "reddit";
  if (host.includes("youtube")) return "youtube";
  if (host.includes("github")) return "github";
  return "other";
}
