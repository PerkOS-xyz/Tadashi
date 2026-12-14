import type { MetadataRoute } from "next";
import { LANGS } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const BASE = "https://www.tadashi.app";

/** Every public page in both languages, so search engines find each stock's page (e.g. "NVDAx", "Tesla en Solana"). */
export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, changeFrequency: "hourly" | "daily") => ({
    url: `${BASE}/en${path}`,
    changeFrequency,
    priority,
    alternates: { languages: Object.fromEntries(LANGS.map((l) => [l, `${BASE}/${l}${path}`])) },
  });
  const pages = [page("", 1, "hourly"), page("/app", 0.8, "hourly"), page("/how", 0.7, "daily"), page("/developers", 0.6, "daily"), page("/contact", 0.3, "daily"), page("/terms", 0.3, "daily"), ...SOLANA_STOCKS.map((s) => page(`/s/${s.ticker}`, 0.9, "hourly"))];
  // One entry per language, each listing the other as its alternate.
  return pages.flatMap((p) => LANGS.map((l) => ({ ...p, url: p.url.replace(`${BASE}/en`, `${BASE}/${l}`) })));
}
