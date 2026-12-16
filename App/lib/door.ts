import "server-only";
// Tadashi's door: which pages count, what a program gets if it pays, and what each one is told past the day's free pages
// (the counting is lib/access/door.ts, which any other app can use). Called from proxy.ts, before a page is rendered.
//
//   a person                  reads on; past 300 pages a day from one browser, one click and another 300
//   search engines, assistants read for free: they bring people. Past 2,000 a day per address, "come back tomorrow"
//   a program                 100 pages a day; then 402 with the price. Paying, or sending its API key, gets the same
//                             question answered by the API, read now
//   the documentation         always free: it is where a program learns how to pay
import { NextResponse, type NextRequest } from "next/server";
import { createDoor, secondsToTomorrow, type Visitor } from "@/lib/access/door";
import { readPass } from "@/lib/access/pass";
import { counted, FREE_PAGES } from "@/lib/free-pages";
import type { Lang } from "@/lib/i18n";
import { tally } from "@/lib/meter";
import { clientKey, visitorHash } from "@/lib/rate";
import { kv, redisConfigured } from "@/lib/stores/redis";
import { challenge, terms } from "@/lib/x402/pay-per-call";
import { PRICE_USD } from "@/lib/x402/price";
import { H_REQUIRED, H_SIGNATURE } from "@/lib/x402/protocol";

const ORIGIN = "https://www.tadashi.app";
export const PASS_COOKIE = "tadashi_pass";
export const passSecret = () => process.env.TADASHI_PASS_SECRET || process.env.CRON_SECRET || "";

const door = createDoor({
  count: (key, ttl) => kv.incr(`tadashi:door:${key}`, ttl),
  hash: (s) => { const [address, ...ua] = s.split(" "); return visitorHash(address) + (ua.length ? visitorHash(`ua ${ua.join(" ").replaceAll(":", ";")}`) : ""); },
  limits: () => FREE_PAGES,
});

/** Null: the page is served. Otherwise, what this visitor gets in its place. */
export async function pageDoor(req: NextRequest, later: (work: Promise<unknown>) => void): Promise<NextResponse | null> {
  if (process.env.PAGES_DOOR === "off" || !redisConfigured() || (req.method !== "GET" && req.method !== "HEAD")) return null;
  const page = counted(req.nextUrl.pathname, req.nextUrl.searchParams);
  if (!page) return null;
  // A payment for this page: the API works out the answer and charges for it (lib/x402/pay-per-call.ts).
  if (page.api && req.headers.get(H_SIGNATURE)) return toApi(req, page.api);
  const { over, kind } = await door.ask({ address: clientKey(req.headers), userAgent: req.headers.get("user-agent"), pass: readPass(passSecret(), req.cookies.get(PASS_COOKIE)?.value) }, later);
  if (!over) return null;
  if (page.api && /^Bearer tds_/.test(req.headers.get("authorization") ?? "")) return toApi(req, page.api);
  return pastTheFreePages(req, page, kind, later);
}

const toApi = (req: NextRequest, api: string) => NextResponse.rewrite(new URL(api, req.nextUrl));

async function pastTheFreePages(req: NextRequest, page: { what: string; api: string | null }, kind: Visitor, later: (work: Promise<unknown>) => void): Promise<NextResponse> {
  const retry = { "retry-after": String(secondsToTomorrow(new Date())), "cache-control": "no-store", vary: "Accept" };
  // A search engine takes 429 as "slower"; any other refusal, as "this page is gone".
  const price = kind !== "search" && page.api ? await terms().catch(() => null) : null;
  const status = price ? 402 : 429;
  later(tally("door", `${kind} ${page.what}`, status));
  const free = FREE_PAGES[kind];
  const asked = price ? challenge(req, price, `Tadashi's pages are free up to ${free} a day${kind === "program" ? " for a program" : ""}, and you have read them. This one, read now and answered as data by ${ORIGIN}${page.api}, is $${PRICE_USD} in USDC on Solana with x402. Or use an API key, free to start, with more calls on a plan: ${ORIGIN}/en/developers. Free pages start again at 00:00 UTC.`) : null;
  if (kind === "person" && (req.headers.get("accept") ?? "").includes("text/html")) {
    const lang = req.nextUrl.pathname.split("/")[1] as Lang;
    const required = asked?.headers.get(H_REQUIRED);
    return new NextResponse(personPage(lang, req.nextUrl.pathname + req.nextUrl.search), { status, headers: { ...retry, "content-type": "text/html; charset=utf-8", ...(required ? { [H_REQUIRED]: required } : {}) } });
  }
  if (asked) return new NextResponse(asked.body, { status, headers: { ...Object.fromEntries(asked.headers), ...retry } });
  return NextResponse.json({ error: { code: "free-pages-used", message: `Tadashi's pages are free up to ${free} a day from one address, and you have read them. They start again at 00:00 UTC. The same facts as data: ${ORIGIN}/en/developers` } }, { status, headers: retry });
}

const WORDS: Record<Lang, { title: string; body: string; go: string; program: string; docs: string }> = {
  en: { title: "Keep reading", body: "Many pages were opened from your connection today. If you are a person, press Continue and keep going: it is free.", go: "Continue", program: `Are you running a program? Its free pages for today are used. From here, each check is $${PRICE_USD}, or use a key.`, docs: "How the API works" },
  es: { title: "Sigue leyendo", body: "Hoy se abrieron muchas páginas desde tu conexión. Si eres una persona, toca Continuar y sigue: es gratis.", go: "Continuar", program: `¿Usas un programa? Sus páginas gratis de hoy se acabaron. Desde aquí, cada revisión cuesta $${PRICE_USD}, o usa una clave.`, docs: "Cómo funciona la API" },
  pt: { title: "Continue lendo", body: "Muitas páginas foram abertas da sua conexão hoje. Se você é uma pessoa, toque em Continuar e siga: é grátis.", go: "Continuar", program: `Usa um programa? As páginas grátis de hoje acabaram. A partir daqui, cada verificação custa $${PRICE_USD}, ou use uma chave.`, docs: "Como funciona a API" },
  ja: { title: "続きを読む", body: "本日、お使いの接続から多くのページが開かれました。人が閲覧している場合は「続ける」を押してください。無料です。", go: "続ける", program: `プログラムをお使いですか？本日の無料ページは終了しました。以降は1回のチェックにつき$${PRICE_USD}、またはAPIキーをご利用ください。`, docs: "APIの使い方" },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What a person sees: one button. No script, so it works in any browser. */
export function personPage(lang: Lang, to: string) {
  const w = WORDS[lang];
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${w.title} · Tadashi</title></head>` +
    `<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#08070d;color:#F2EFF8;font:16px/1.6 system-ui,sans-serif"><main style="max-width:27rem;padding:24px">` +
    `<h1 style="font-size:28px;line-height:1.2;font-weight:600;margin:0 0 12px">${w.title}</h1><p style="margin:0 0 24px;color:#CFCBDD">${w.body}</p>` +
    `<form method="post" action="/api/pass"><input type="hidden" name="to" value="${esc(to)}"><button style="font:inherit;font-weight:600;min-height:48px;padding:0 28px;border:0;border-radius:12px;background:#14F195;color:#08070d;cursor:pointer">${w.go}</button></form>` +
    `<p style="margin:32px 0 0;padding-top:20px;border-top:1px solid #2a2638;font-size:14px;color:#A7A2B8">${w.program} <a href="/${lang}/developers" style="color:#14F195">${w.docs}</a></p></main></body></html>`;
}
