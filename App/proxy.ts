import { NextResponse, type NextRequest } from "next/server";

const LANGS = ["en", "es"];

/** Sends "/" and any path without a language to /en or /es (cookie, then browser language). */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
