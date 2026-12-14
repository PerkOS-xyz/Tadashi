import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { FeaturedChart } from "@/components/featured-chart";
import { FilteredGrid } from "@/components/filtered-grid";
import { Waves } from "@/components/fx/waves";
import { MarketPulse } from "@/components/market-pulse";
import { OrderFlow } from "@/components/order-flow";
import { getOrderFlow } from "@/lib/order-flow";
import { StockSearch } from "@/components/stock-search";
import { TickerTape } from "@/components/ticker-tape";
import { getCompare } from "@/lib/compare";
import { compactUsd, dict, isLang, nyTime, type Lang } from "@/lib/i18n";
import { getBoard, getSeries } from "@/lib/market-board";
import { marketState, nextOpen } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { TrackView } from "@/components/track";

const FEATURED = "NVDA";
/** A real receipt anchored on Solana mainnet (NVDA, $500, 11 Dec 2026): shows the end of the flow without a wallet. */
const SAMPLE_RECEIPT = "7b5fe5b2124e";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const items = SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, name: s.name }));

  return (
    <main className="pb-12">
      <TrackView event="visit_home" />
      {/* Full-bleed ticker tape across the top of the page. */}
      <div className="relative left-1/2 w-screen -translate-x-1/2">
        <Suspense fallback={<div className="h-[38px] border-b border-line bg-panel/60" />}>
          <Tape lang={lang} />
        </Suspense>
      </div>

      <section className="relative mt-10 grid items-start gap-10 lg:grid-cols-[1fr_1.15fr]">
        {/* Light waves and a soft brand glow behind the hero (decor under the content, not over data). */}
        <div className="pointer-events-none absolute left-1/2 top-[-80px] -z-10 h-[620px] w-screen -translate-x-1/2 overflow-hidden" aria-hidden>
          <div className="absolute left-[8%] top-10 h-80 w-80 rounded-full bg-sol-purple/25 blur-[120px]" />
          <div className="absolute right-[12%] top-40 h-72 w-72 rounded-full bg-sol-green/10 blur-[120px]" />
          <Waves className="absolute inset-x-0 bottom-0 h-[460px] w-full opacity-90" />
        </div>
        <div className="lg:pt-6">
          <p className="num inline-flex items-center gap-2 rounded-full border border-sol-purple/40 bg-sol-purple/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-purple-light">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-sol-purple" aria-hidden />
            {t.kicker}
          </p>
          <h1 className="mt-4 font-display text-4xl font-bold leading-[1.12] sm:text-6xl">
            {t.heroTitleA}
            <span className="text-shine italic">{t.heroTitleB}</span>
          </h1>
          <p className="mt-5 text-lg text-mute">{t.heroBody}</p>
          <div className="mt-8">
            <StockSearch lang={lang} items={items} placeholder={t.searchPlaceholder} emptyText={t.searchEmpty} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
            {t.trust.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-sol-green" aria-hidden />
                {x}
              </span>
            ))}
          </p>
          <div className="mt-6 rounded-xl border border-sol-green/30 bg-sol-green/[0.05] px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-sol-green">{t.judgeTitle}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href={`/${lang}/s/NVDA?amount=500`} className="rounded-full bg-sol-green px-3.5 py-1.5 text-sm font-medium text-ink hover:brightness-110">
                {t.judgeCheck} →
              </Link>
              <Link href={`/${lang}/r/${SAMPLE_RECEIPT}`} className="rounded-full border border-line px-3.5 py-1.5 text-sm text-paper hover:border-sol-green/60">
                {t.judgeReceipt} →
              </Link>
            </div>
            <p className="mt-2 text-xs text-mute">{t.judgeNote}</p>
          </div>
          <Suspense fallback={<div className="skeleton mt-6 h-10" />}>
            <MarketPill lang={lang} />
          </Suspense>
        </div>
        <Suspense fallback={<div className="skeleton h-[420px] rounded-xl" />}>
          <Featured lang={lang} />
        </Suspense>
      </section>

      <div className="mt-10">
        <Suspense fallback={<div className="skeleton h-14 rounded-xl" />}>
          <Flow lang={lang} />
        </Suspense>
      </div>

      <div className="mt-12">
        <Suspense fallback={<div className="skeleton h-36 rounded-xl" />}>
          <Pulse lang={lang} />
        </Suspense>
      </div>

      <section className="relative mt-14">
        <div className="dots pointer-events-none absolute -inset-x-10 -top-10 bottom-0 -z-10" aria-hidden />
        <h2 className="font-display text-2xl font-bold">{t.liveTitle}</h2>
        <div className="mt-5">
          <Suspense fallback={<div className="skeleton h-72 rounded-xl" />}>
            <Grid lang={lang} />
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
      </section>
    </main>
  );
}

async function Tape({ lang }: { lang: Lang }) {
  await connection();
  const board = await getBoard(new Date()).catch(() => null);
  if (!board) return <div className="h-[38px] border-b border-line" />;
  return <TickerTape lang={lang} label={dict(lang).marketFeed} initial={board.rows.map((r) => ({ ticker: r.ticker, price: r.price, change24hPct: r.change24hPct }))} />;
}

async function Pulse({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const [board, trades, refs] = await Promise.all([
    getBoard(now).catch(() => null),
    getOrderFlow(120).catch(() => []),
    Promise.all(SOLANA_STOCKS.map((s) => getCompare(s.ticker, now).then((c) => [s.ticker, c?.reference?.priceUsd ?? null] as const).catch(() => [s.ticker, null] as const))),
  ]);
  const ref = new Map(refs);
  let gap: { ticker: string; pct: number } | null = null;
  for (const r of board?.rows ?? []) {
    const c = ref.get(r.ticker);
    if (r.price == null || c == null) continue;
    const pct = (r.price / c - 1) * 100;
    if (!gap || Math.abs(pct) > Math.abs(gap.pct)) gap = { ticker: r.ticker, pct };
  }
  const hourAgo = now.getTime() - 3_600_000;
  const recent = trades.filter((x) => new Date(x.at).getTime() >= hourAgo);
  const issuers = new Set(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.issuer))).size;
  return (
    <MarketPulse
      lang={lang}
      data={{
        gap,
        tradesHour: recent.length,
        volumeHour: recent.reduce((a, x) => a + x.usd, 0),
        versions: SOLANA_STOCKS.reduce((a, s) => a + s.versions.length, 0),
        issuers,
      }}
      labels={{
        title: t.pulseTitle,
        gap: t.pulseGap,
        gapHint: t.pulseGapHint,
        trades: t.pulseTrades,
        tradesHint: t.pulseTradesHint(compactUsd(lang, recent.reduce((a, x) => a + x.usd, 0))),
        versions: t.pulseVersions,
        versionsHint: t.pulseVersionsHint(issuers),
      }}
    />
  );
}

async function Flow({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const trades = await getOrderFlow().catch(() => []);
  return <OrderFlow lang={lang} initial={trades} labels={{ title: t.flowTitle, source: t.flowSource, buy: t.flowBuy, sell: t.flowSell }} />;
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
      copy={{ estClose: t.estCloseShort, check: t.checkTicker, ranges: t.ranges, loading: t.loading, kicker: t.featuredKicker, vsEstClose: t.vsEstClose, nextOpen: t.nextOpen }}
    />
  );
}

async function MarketPill({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const { status, lastClose } = marketState(now);
  const open = status === "open";
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-medium ${open ? "border-sol-green/40 text-sol-green" : "border-line text-paper"}`}>
        <span className={`h-2 w-2 rounded-full ${open ? "live-dot bg-sol-green" : "bg-mute"}`} aria-hidden />
        {open ? t.marketOpen : t.marketClosed}
      </span>
      <span className="text-mute">
        {open ? `${t.lastClose}: ${nyTime(lang, lastClose)}` : `${t.nextOpen}: ${nyTime(lang, nextOpen(now))}`}
      </span>
      <p className="w-full text-xs text-mute">{open ? t.openNote : t.closedNote}</p>
    </div>
  );
}
