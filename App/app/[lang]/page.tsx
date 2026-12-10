import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { StockSearch } from "@/components/stock-search";
import { Gap } from "@/components/gap";
import { getCompare } from "@/lib/compare";
import { dict, isLang, nyTime, usd, type Lang } from "@/lib/i18n";
import { marketState, nextOpen } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const items = SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, name: s.name }));

  return (
    <main className="py-12 sm:py-16">
      <section className="max-w-2xl">
        <h1 className="font-display text-4xl font-bold leading-[1.15] sm:text-5xl">{t.heroTitle}</h1>
        <p className="mt-5 text-lg text-mute">{t.heroBody}</p>
        <div className="mt-8">
          <StockSearch lang={lang} items={items} placeholder={t.searchPlaceholder} emptyText={t.searchEmpty} />
        </div>
      </section>

      <Suspense fallback={<div className="skeleton mt-10 h-12" />}>
        <MarketLine lang={lang} />
      </Suspense>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-bold">{t.stocksTitle}</h2>
        <Suspense fallback={<TableSkeleton />}>
          <StocksTable lang={lang} />
        </Suspense>
      </section>

      <section className="mt-16">
        <h2 className="font-display text-2xl font-bold">{t.howTitle}</h2>
        <ol className="mt-6 grid gap-8 sm:grid-cols-[1.2fr_1fr_1fr]">
          {t.howSteps.map((step, i) => (
            <li key={step.title}>
              <p className="num text-sm text-mute">0{i + 1}</p>
              <p className="mt-1 font-medium">{step.title}</p>
              <p className="mt-1 text-sm text-mute">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

async function MarketLine({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const { status, lastClose } = marketState(now);
  const open = status === "open";
  return (
    <p className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line px-4 py-3 text-sm">
      <span className={`inline-flex items-center gap-2 font-medium ${open ? "text-sol-green" : "text-paper"}`}>
        <span className={`h-2 w-2 rounded-full ${open ? "bg-sol-green" : "bg-mute"}`} aria-hidden />
        {open ? t.marketOpen : t.marketClosed}
      </span>
      <span className="text-mute">
        {t.lastClose}: {nyTime(lang, lastClose)}
        {!open && <> · {t.nextOpen}: {nyTime(lang, nextOpen(now))}</>}
      </span>
      <span className="text-mute">{open ? t.openNote : t.closedNote}</span>
    </p>
  );
}

async function StocksTable({ lang }: { lang: Lang }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const rows = await Promise.all(SOLANA_STOCKS.map((s) => getCompare(s.ticker, now).catch(() => null)));

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left">
        <thead className="text-xs uppercase tracking-wider text-mute">
          <tr className="border-b border-line">
            <th className="py-3 pr-4 font-normal">{t.colStock}</th>
            <th className="hidden py-3 pr-4 font-normal sm:table-cell">{t.colVersions}</th>
            <th className="py-3 pr-4 text-right font-normal">{t.colCheapest}</th>
            <th className="py-3 font-normal">{t.colVsClose}</th>
          </tr>
        </thead>
        <tbody>
          {SOLANA_STOCKS.map((s, i) => {
            const r = rows[i];
            const tradable = r?.versions.filter((v) => v.tradable).length ?? 0;
            return (
              <tr key={s.ticker} className="group border-b border-line">
                <td className="py-3.5 pr-4">
                  <Link href={`/${lang}/s/${s.ticker}`} className="flex flex-col group-hover:text-sol-purple sm:flex-row sm:items-baseline sm:gap-3">
                    <span className="num w-14 font-medium">{s.ticker}</span>
                    <span className="text-xs text-mute sm:text-sm">{s.name}</span>
                  </Link>
                </td>
                <td className="hidden py-3.5 pr-4 text-sm text-mute sm:table-cell">{t.versionsCount(tradable)}</td>
                <td className="num py-3.5 pr-4 text-right text-sm">
                  {r?.cheapest?.priceUsd ? usd(lang, r.cheapest.priceUsd) : r ? "—" : <span className="text-mute">{t.errorPrices}</span>}
                </td>
                <td className="py-3.5">{r && r.market === "closed" ? <Gap value={r.cheapest?.gapPct ?? null} /> : <span className="num text-mute">—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="mt-4 space-y-3" aria-busy>
      {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-9" />)}
    </div>
  );
}
