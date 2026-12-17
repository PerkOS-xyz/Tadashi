import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { FeaturedChart } from "@/components/featured-chart";
import { FilteredGrid } from "@/components/filtered-grid";
import { Waves } from "@/components/fx/waves";
import { OrderFlow } from "@/components/order-flow";
import { getOrderFlow } from "@/lib/order-flow";
import { StockSearch } from "@/components/stock-search";
import { getCompare } from "@/lib/compare";
import { dict, isLang, nyTime, type Lang } from "@/lib/i18n";
import { getBoard, getSeries } from "@/lib/market-board";
import { marketState, nextOpen, overnightOpen } from "@/lib/market/nyse";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { shortIssuer } from "@/lib/summary";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { TrackView } from "@/components/track";
import { PLANS } from "@/lib/api/plans";
import { visitPace } from "@/lib/visitor";

const FEATURED = "NVDA";
/** A real receipt anchored on Solana mainnet (NVDA, $500, 14 Dec 2026): shows the end of the flow without a wallet. */
const SAMPLE_RECEIPT = "a25a4a83ec70";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const items = SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, name: s.name }));

  return (
    <main className="pb-12">
      <TrackView event="visit_home" />

      {/* First screen: one question, one action, one real proof. Market data lives below. */}
      <section className="relative mt-10 sm:mt-16">
        <div className="pointer-events-none absolute left-1/2 top-[-80px] -z-10 h-[620px] w-screen -translate-x-1/2 overflow-hidden" aria-hidden>
          {/* Light only on larger screens: big blurs cost too much on a low-end phone. */}
          <div className="absolute left-[8%] top-10 hidden h-80 w-80 rounded-full bg-sol-purple/25 blur-[120px] sm:block" />
          <div className="absolute right-[12%] top-40 hidden h-72 w-72 rounded-full bg-sol-green/10 blur-[120px] sm:block" />
          <Waves className="absolute inset-x-0 bottom-0 hidden h-[460px] w-full opacity-90 sm:block" />
        </div>
        <div className="max-w-3xl">
          <p className="num inline-flex items-center gap-2 rounded-full border border-sol-purple/40 bg-sol-purple/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-purple-light">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-sol-purple" aria-hidden />
            {t.kicker}
          </p>
          <h1 className="mt-4 font-display text-4xl font-bold leading-[1.12] sm:text-6xl">
            {t.heroTitleA}
            <span className="text-shine italic">{t.heroTitleB}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-mute">{t.heroBody}</p>
          <div className="mt-7">
            <Link
              href={`/${lang}/s/${FEATURED}?amount=50`}
              className="inline-flex items-center gap-2 rounded-lg bg-sol-purple px-5 py-3 text-base font-medium text-white shadow-[0_0_24px_-6px_var(--sol-purple)] transition-[filter] hover:brightness-110"
            >
              {t.heroCta} <span aria-hidden>→</span>
            </Link>
          </div>
          <p className="mt-3 max-w-xl text-sm text-mute">{t.heroNeed}</p>
          <p className="mt-5 text-sm text-mute">{t.heroOr}</p>
          <div className="mt-2 max-w-xl">
            <StockSearch lang={lang} items={items} placeholder={t.searchPlaceholder} emptyText={t.searchEmpty} />
          </div>
          <Suspense fallback={null}>
            <Proof lang={lang} />
          </Suspense>
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
            {t.trust.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-sol-green" aria-hidden />
                {x}
              </span>
            ))}
          </p>
          <p className="mt-2 text-sm">
            <Link href={`/${lang}/r/${SAMPLE_RECEIPT}`} className="text-sol-blue hover:underline">{t.heroReceipt} →</Link>
          </p>
          <Suspense fallback={<div className="skeleton mt-6 h-10" />}>
            <MarketPill lang={lang} />
          </Suspense>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="font-display text-2xl font-bold">{t.howTitle}</h2>
        <ol className="relative mt-8 grid gap-8 sm:grid-cols-3">
          {/* A beam of light travelling along the steps: compare → see → keep. */}
          <span className="how-beam pointer-events-none absolute left-[6%] right-[6%] top-5 hidden h-px sm:block" aria-hidden />
          {t.howSteps.map((step, i) => (
            <li key={step.title} className="reveal relative">
              <span
                className="num relative z-10 grid h-10 w-10 place-items-center rounded-full border border-line bg-panel text-sm text-paper"
                style={{ boxShadow: `0 0 24px -6px ${["var(--sol-purple)", "var(--sol-green)", "var(--sol-magenta)"][i]}` }}
              >
                0{i + 1}
              </span>
              <p className="mt-4 font-medium">{step.title}</p>
              <p className="mt-1 text-sm text-mute">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm">
          <Link href={`/${lang}/how`} className="text-sol-blue hover:underline">{t.howMore} →</Link>
        </p>
      </section>

      <h2 className="mt-20 border-t border-line pt-10 text-xs uppercase tracking-[0.2em] text-mute">{t.marketTitle}</h2>
      <section className="mt-6">
        <h2 className="font-display text-2xl font-bold">{t.chartTitle}</h2>
        <div className="mt-5 max-w-3xl">
          <Suspense fallback={<div className="skeleton h-[420px] rounded-xl" />}>
            <Featured lang={lang} />
          </Suspense>
        </div>
        <p className="mt-2 text-xs text-mute">{t.dataBy}</p>
      </section>

      <div className="mt-10">
        <Suspense fallback={<div className="skeleton h-14 rounded-xl" />}>
          <Flow lang={lang} />
        </Suspense>
      </div>

      <section className="relative mt-14">
        <div className="dots pointer-events-none absolute inset-x-0 -top-10 bottom-0 -z-10 sm:-inset-x-10" aria-hidden />
        <h2 className="font-display text-2xl font-bold">{t.liveTitle}</h2>
        <div className="mt-5">
          <Suspense fallback={<div className="skeleton h-72 rounded-xl" />}>
            <Grid lang={lang} />
          </Suspense>
        </div>
        <p className="mt-3 text-xs text-mute">{t.dataBy}</p>
      </section>

      {/* The paid part of Tadashi, in plain sight: the web stays free, the API is what pays for it. */}
      <section className="mt-14 rounded-2xl border border-sol-purple/30 bg-gradient-to-br from-sol-purple/10 to-transparent p-6 sm:p-8">
        <p className="text-xs uppercase tracking-wider text-purple-light">{t.apiStripKicker}</p>
        <h2 className="mt-1 font-display text-2xl font-bold">{t.apiStripTitle}</h2>
        <p className="mt-2 max-w-2xl text-sm text-mute">{t.apiStripBody(price(PLANS.starter.priceUsd), price(PLANS.pro.priceUsd))}</p>
        <Link href={`/${lang}/developers`} className="mt-4 inline-block rounded-md bg-paper px-4 py-2 text-sm font-medium text-ink hover:opacity-90">{t.apiStripCta} →</Link>
      </section>

    </main>
  );
}

async function Flow({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  // This page reads only saved data; counting the visit is what lets the stock pages know a program is going round.
  const [flow] = await Promise.all([getOrderFlow().catch(() => null), visitPace()]);
  if (!flow?.trades.length) return null; // no strip rather than an empty one
  return <OrderFlow lang={lang} initial={flow} labels={{ live: t.flowTitle, recent: t.flowRecent, source: t.flowSource, buy: t.flowBuy, sell: t.flowSell }} />;
}

async function Grid({ lang }: { lang: Lang }) {
  await connection();
  const board = await getBoard(new Date()).catch(() => null);
  if (!board) return <p className="rounded-lg border border-line px-4 py-3 text-mute">{dict(lang).errorPrices}</p>;
  return <FilteredGrid lang={lang} rows={board.rows} />;
}

async function Featured({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const tickers = SOLANA_STOCKS.map((s) => s.ticker);
  const [initial, closes] = await Promise.all([
    getSeries(FEATURED, 1).catch(() => [] as [number, number][]),
    Promise.all(tickers.map((tk) => getCompare(tk, now).then((c) => [tk, c?.reference?.priceUsd ?? null] as const).catch(() => [tk, null] as const))),
  ]);
  return (
    <FeaturedChart
      lang={lang}
      ticker={FEATURED}
      initial={initial}
      estCloses={Object.fromEntries(closes)}
      tickers={tickers}
      names={Object.fromEntries(SOLANA_STOCKS.map((s) => [s.ticker, s.name]))}
      nextOpen={nyTime(lang, nextOpen(now))}
      copy={{ estClose: t.estCloseShort, check: t.checkTicker, ranges: t.ranges, loading: t.loading, unavailable: t.chartUnavailable, kicker: t.featuredKicker, vsEstClose: t.vsEstClose, nextOpen: t.nextOpen }}
    />
  );
}

async function MarketPill({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const { status, lastClose } = marketState(now);
  const open = status === "open";
  const night = open ? null : overnightOpen(now);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-medium ${open ? "border-sol-green/40 text-sol-green" : "border-line text-paper"}`}>
        <span className={`h-2 w-2 rounded-full ${open ? "live-dot bg-sol-green" : "bg-mute"}`} aria-hidden />
        {open ? t.marketOpen : t.marketClosed}
      </span>
      <span className="text-mute">
        {open ? `${t.lastClose}: ${nyTime(lang, lastClose)}` : `${t.nextOpen}: ${nyTime(lang, nextOpen(now))}`}
      </span>
      <p className="w-full text-xs text-mute">{open ? t.openNote : t.closedNote}{!open && <> {night ? t.overnight(nyTime(lang, night)) : t.overnightOn}</>}</p>
    </div>
  );
}

/** One real fact under the button, read from Solana right now: a token of the featured stock a normal wallet can't buy. */
async function Proof({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const stock = SOLANA_STOCKS.find((s) => s.ticker === FEATURED);
  if (!stock) return null;
  const read = await Promise.all(stock.versions.map(async (v) => ({ v, c: await solanaRpc.controls(v.mint).catch(() => null) })));
  const blocked = read.find((x) => x.c?.frozenByDefault);
  if (!blocked) return null;
  return (
    <div className="mt-6 max-w-xl rounded-xl border border-line bg-panel/60 px-4 py-3">
      <p className="text-xs text-mute">{t.proofKicker}</p>
      <p className="mt-1 flex gap-2 text-sm">
        <span className="text-red-300" aria-hidden>✕</span>
        {t.proofBlocked(stock.name, shortIssuer(blocked.v.issuer))}
      </p>
    </div>
  );
}

const price = (n: number) => "$" + n;
