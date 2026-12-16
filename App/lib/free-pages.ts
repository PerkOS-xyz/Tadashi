// Which of Tadashi's pages are counted, how many are free each day (UTC), and the API call that answers the same as each.
// One place for the door (lib/door.ts), the API and the docs. Pure.
import type { Limits } from "@/lib/access/door";
import { isLang } from "@/lib/i18n";

const env = (name: string, otherwise: number) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? Math.floor(n) : otherwise; };
export const FREE_PAGES: Limits = {
  program: env("PAGES_PER_DAY_PROGRAM", 100),
  person: env("PAGES_PER_DAY_PERSON", 300),
  address: env("PAGES_PER_DAY_ADDRESS", 3000),
  search: env("PAGES_PER_DAY_SEARCH", 2000),
};

/** The pages that count, and the API call that answers the same. Null: a page that doesn't count. */
export function counted(pathname: string, q: URLSearchParams): { what: string; api: string | null } | null {
  const m = /^\/([a-z]{2})(?:\/(.*?))?\/?$/.exec(pathname);
  if (!m || !isLang(m[1])) return null;
  const rest = m[2] ?? "";
  if (rest === "" || rest === "app") return { what: rest || "home", api: "/api/v1/tokens" };
  const stock = /^s\/([A-Za-z.]{1,10})$/.exec(rest);
  if (stock) {
    const amount = Number(q.get("amount"));
    return { what: "stock", api: `/api/v1/check?${new URLSearchParams({ ticker: stock[1].toUpperCase(), amount: String(Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 500), lang: m[1] })}` };
  }
  return /^r\/[^/]+$/.test(rest) ? { what: "receipt", api: null } : null;
}

/**
 * What an API call asks for. A program that pays at a page's address is passed on to the API (lib/door.ts), and the API
 * still sees the page's address: then the question is the one of that page.
 */
export function callParams(req: Request): URLSearchParams {
  const u = new URL(req.url);
  const page = counted(u.pathname, u.searchParams);
  return page?.api ? new URL(page.api, u).searchParams : u.searchParams;
}
