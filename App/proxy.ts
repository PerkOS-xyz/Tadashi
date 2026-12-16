import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { pageDoor } from "@/lib/door";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const LANGS = ["en", "es", "pt", "ja"];
const TICKERS = new Set(SOLANA_STOCKS.map((s) => s.ticker));

/** Sends "/" and any path without a language to /en, /es, /pt or /ja (cookie, then browser language). */
export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  // The Markdown of a page is asked for at the page's own address, where it is counted like any other read.
  if (pathname.startsWith("/api/md")) {
    const page = request.nextUrl.clone();
    page.pathname = pathname.slice(7).replace(/^\/+/, "/") || "/";
    return NextResponse.redirect(page, 308);
  }
  // A stock Tadashi doesn't track: the same "not covered" page, with a real 404 (a streamed page can't set it later).
  const stock = /^\/(?:en|es|pt|ja)\/s\/([^/]+)\/?$/.exec(pathname);
  if (stock && !TICKERS.has(decodeURIComponent(stock[1]).toUpperCase())) return NextResponse.rewrite(request.nextUrl, { status: 404 });
  if (LANGS.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) {
    // Past the day's free pages: the price for a program, one click for a person (lib/door.ts).
    const instead = await pageDoor(request, (work) => event.waitUntil(work));
    if (instead) return instead;
    // Agents that ask for Markdown get the same page as Markdown; browsers keep getting HTML.
    if (wantsMarkdown(request)) {
      const md = request.nextUrl.clone();
      md.pathname = `/api/md${pathname}`;
      return NextResponse.rewrite(md);
    }
    return;
  }
  const saved = request.cookies.get("lang")?.value;
  const accept = request.headers.get("accept-language") ?? "";
  // The first of the browser's languages that Tadashi speaks; English otherwise.
  const asked = accept.toLowerCase().split(",").map((p) => p.trim().slice(0, 2));
  const lang = saved && LANGS.includes(saved) ? saved : asked.find((l) => LANGS.includes(l)) ?? "en";
  request.nextUrl.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

/** "Accept: text/markdown" without text/html ranked above it. */
function wantsMarkdown(request: NextRequest) {
  const accept = (request.headers.get("accept") ?? "").toLowerCase();
  if (!accept.includes("text/markdown")) return false;
  const q = (type: string) => {
    const part = accept.split(",").map((p) => p.trim()).find((p) => p.startsWith(type));
    if (!part) return -1;
    const m = /;\s*q=([0-9.]+)/.exec(part);
    return m ? Number(m[1]) : 1;
  };
  return q("text/markdown") >= q("text/html");
}

export const config = {
  // Skip Next internals, API routes and files with an extension.
  // A link the browser gets ready before it is pressed is not a page someone read: it isn't counted. That is a request
  // with both headers; with one of them alone, this runs.
  matcher: [
    { source: "/((?!_next|api|.*\\..*).*)", missing: [{ type: "header", key: "next-router-prefetch" }] },
    { source: "/((?!_next|api|.*\\..*).*)", missing: [{ type: "header", key: "rsc" }] },
    "/api/md/:path*",
  ],
};
