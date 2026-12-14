import { NextResponse, type NextRequest } from "next/server";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const LANGS = ["en", "es"];
const TICKERS = new Set(SOLANA_STOCKS.map((s) => s.ticker));

/** Sends "/" and any path without a language to /en or /es (cookie, then browser language). */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // A stock Tadashi doesn't track: the same "not covered" page, with a real 404 (a streamed page can't set it later).
  const stock = /^\/(?:en|es)\/s\/([^/]+)\/?$/.exec(pathname);
  if (stock && !TICKERS.has(decodeURIComponent(stock[1]).toUpperCase())) return NextResponse.rewrite(request.nextUrl, { status: 404 });
  if (LANGS.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) return;
  const saved = request.cookies.get("lang")?.value;
  const accept = request.headers.get("accept-language") ?? "";
  const lang = saved && LANGS.includes(saved) ? saved : /^es\b|,\s*es\b/i.test(accept) || accept.toLowerCase().startsWith("es") ? "es" : "en";
  request.nextUrl.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

export const config = {
  // Skip Next internals, API routes and files with an extension.
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
