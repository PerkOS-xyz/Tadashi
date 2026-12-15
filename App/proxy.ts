import { NextResponse, type NextRequest } from "next/server";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const LANGS = ["en", "es", "pt", "ja"];
const TICKERS = new Set(SOLANA_STOCKS.map((s) => s.ticker));

/** Sends "/" and any path without a language to /en, /es, /pt or /ja (cookie, then browser language). */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // A stock Tadashi doesn't track: the same "not covered" page, with a real 404 (a streamed page can't set it later).
  const stock = /^\/(?:en|es|pt|ja)\/s\/([^/]+)\/?$/.exec(pathname);
  if (stock && !TICKERS.has(decodeURIComponent(stock[1]).toUpperCase())) return NextResponse.rewrite(request.nextUrl, { status: 404 });
  if (LANGS.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) return;
  const saved = request.cookies.get("lang")?.value;
  const accept = request.headers.get("accept-language") ?? "";
  // The first of the browser's languages that Tadashi speaks; English otherwise.
  const asked = accept.toLowerCase().split(",").map((p) => p.trim().slice(0, 2));
  const lang = saved && LANGS.includes(saved) ? saved : asked.find((l) => LANGS.includes(l)) ?? "en";
  request.nextUrl.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

export const config = {
  // Skip Next internals, API routes and files with an extension.
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
