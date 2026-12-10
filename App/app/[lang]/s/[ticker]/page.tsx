import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Gap } from "@/components/gap";
import { getCompare, stockByTicker } from "@/lib/compare";
import { compactUsd, dict, isLang, nyTime, pct, usd, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export function generateStaticParams() {
  return SOLANA_STOCKS.map((s) => ({ ticker: s.ticker }));
}

export default function ComparePage({ params }: PageProps<"/[lang]/s/[ticker]">) {
  return (
    <main className="py-10 sm:py-14">
      <Suspense fallback={<CompareSkeleton />}>
        <Compare params={params} />
      </Suspense>
    </main>
  );
}

async function Compare({ params }: { params: PageProps<"/[lang]/s/[ticker]">["params"] }) {
  const { lang: raw, ticker } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const stock = stockByTicker(ticker);
  if (!stock) notFound();
  return (
    <>
      <Link href={`/${lang}`} className="text-sm text-mute hover:text-paper">← {t.back}</Link>
      <h1 className="mt-4 font-display text-4xl font-bold sm:text-5xl">{t.compareTitle(stock.ticker)}</h1>
      <p className="mt-3 max-w-2xl text-mute">{t.compareBody}</p>
      <Suspense fallback={<CompareSkeleton />}>
        <CompareBody lang={lang} ticker={stock.ticker} />
      </Suspense>
    </>
  );
}

async function CompareBody({ lang, ticker }: { lang: Lang; ticker: string }) {
  await connection();
  const t = dict(lang);
  const data = await getCompare(ticker, new Date()).catch(() => null);
  if (!data) return <p className="mt-10 rounded-lg border border-line px-4 py-3 text-mute">{t.errorPrices}</p>;

  const { reference, market, cheapest, versions } = data;
  const closed = market === "closed";
  const gapWord = (g: number) => (Math.abs(g) < 0.05 ? t.atClose : `${pct(g)} ${g > 0 ? t.above : t.below}`);

  return (
    <>
      {reference && (
        <section className="mt-8 border-l-2 border-sol-blue pl-4">
          <p className="text-sm text-mute">{t.closedAt(ticker)}</p>
          <p className="num mt-1 text-3xl font-medium">{usd(lang, reference.priceUsd)}</p>
          <p className="mt-1 text-sm text-mute">{nyTime(lang, new Date(reference.closeAt))}</p>
          <details className="mt-2 text-sm text-mute">
            <summary className="cursor-pointer text-sol-blue">{t.measuredHow}</summary>
            <p className="mt-2 max-w-xl">{t.measuredBody(reference.sampleSize)}</p>
          </details>
        </section>
      )}

      <section className="mt-8 max-w-2xl rounded-lg border border-sol-purple/50 bg-sol-purple/10 px-5 py-4">
        <p className="text-lg leading-relaxed">
          {!cheapest?.priceUsd
            ? t.verdictNone
            : closed && cheapest.gapPct != null
              ? t.verdictClosed(cheapest.symbol, cheapest.issuer, usd(lang, cheapest.priceUsd), gapWord(cheapest.gapPct))
              : t.verdictOpen(cheapest.symbol, cheapest.issuer, usd(lang, cheapest.priceUsd))}
        </p>
        {closed && cheapest?.gapPct != null && Math.abs(cheapest.gapPct) >= 0.5 && (
          <p className="mt-2 text-sm text-mute">{t.driftNote(nyTime(lang, data.nextOpen))}</p>
        )}
      </section>

      <section className="mt-10">
        <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr] gap-4 border-b border-line pb-3 text-xs uppercase tracking-wider text-mute sm:grid">
          <span>{t.issuer}</span>
          <span className="text-right">{t.price}</span>
          <span>{t.colVsClose}</span>
          <span className="text-right">{t.volume}</span>
        </div>
        <ul>
          {versions.map((v) => {
            const isBest = cheapest?.mint === v.mint;
            return (
              <li key={v.mint} className={`border-b border-line py-4 ${v.tradable ? "" : "opacity-60"}`}>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-[1.6fr_1fr_1fr_1fr] sm:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="num font-medium">{v.symbol}</span>
                      {isBest && <span className="rounded bg-sol-green/15 px-1.5 py-0.5 text-xs text-sol-green">{t.cheapest}</span>}
                      {!v.tradable && <span className="rounded bg-line px-1.5 py-0.5 text-xs text-mute">{t.notTradable}</span>}
                    </p>
                    <p className="text-sm text-mute">{v.issuer}</p>
                  </div>
                  <p className="num text-right text-lg">{v.priceUsd ? usd(lang, v.priceUsd) : "—"}</p>
                  <div className="flex items-center gap-2">
                    {closed ? <Gap value={v.gapPct} emphasis={isBest} /> : <span className="num text-mute">—</span>}
                    <span className="text-xs text-mute sm:hidden">{t.colVsClose}</span>
                  </div>
                  <p className="num text-right text-sm text-mute">
                    <span className="mr-1 font-sans text-xs sm:hidden">{t.volume}</span>
                    {compactUsd(lang, v.volume24hUsd ?? 0)}
                  </p>
                </div>
                {!v.tradable && <p className="mt-2 text-sm text-mute">{t.notTradableHint}</p>}
                <details className="mt-2 text-xs text-mute">
                  <summary className="cursor-pointer hover:text-paper">{t.details}</summary>
                  <p className="mt-2">
                    {t.mint}: <span className="num break-all text-paper">{v.mint}</span>{" "}
                    <a className="text-sol-blue hover:underline" href={`https://solscan.io/token/${v.mint}`} target="_blank" rel="noreferrer">{t.viewOnSolscan}</a>
                  </p>
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function CompareSkeleton() {
  return (
    <div className="mt-8 space-y-4" aria-busy>
      <div className="skeleton h-20 w-56" />
      <div className="skeleton h-24 max-w-2xl" />
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-14" />)}
    </div>
  );
}
