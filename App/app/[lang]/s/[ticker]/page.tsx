import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { AmountPicker } from "@/components/amount-picker";
import { BuyPanel } from "@/components/buy-panel";
import { FeaturedChart } from "@/components/featured-chart";
import { Gap } from "@/components/gap";
import { Sparkline } from "@/components/sparkline";
import { ReceiptButton } from "@/components/receipt-button";
import { ShareButton } from "@/components/share-button";
import { TrackView } from "@/components/track";
import { AMOUNTS, getCheck, parseAmount, type CheckData } from "@/lib/check";
import { getCompare, stockByTicker } from "@/lib/compare";
import { getCurve } from "@/lib/curve";
import { isSuspect, type Flag } from "@/lib/guard";
import { getSeries } from "@/lib/market-board";
import { nextOpen } from "@/lib/market/nyse";
import { compactUsd, dict, feePct, gapPhrase, isLang, nyTime, pct, shares, usd, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export function generateStaticParams() {
  return SOLANA_STOCKS.map((s) => ({ ticker: s.ticker }));
}

type Props = PageProps<"/[lang]/s/[ticker]">;

const issuersOf = (stock: NonNullable<ReturnType<typeof stockByTicker>>) => [...new Set(stock.versions.map((v) => v.issuer))].join(", ");

/** Its own title and description, so a shared link reads "NVDA on Solana: 4 versions" and not the home page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, ticker } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const stock = stockByTicker(ticker);
  if (!stock) return {};
  const t = dict(lang);
  const title = t.stockMetaTitle(stock.ticker, stock.versions.length);
  const description = t.stockMetaDesc(stock.ticker, stock.name, issuersOf(stock));
  const path = `/${lang}/s/${stock.ticker}`;
  return {
    title,
    description,
    alternates: { canonical: path, languages: { en: `/en/s/${stock.ticker}`, es: `/es/s/${stock.ticker}` } },
    openGraph: { title, description, url: path, siteName: "Tadashi", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function ComparePage({ params, searchParams }: Props) {
  return (
    <main className="py-10 sm:py-14">
      <Suspense fallback={<CompareSkeleton />}>
        <Compare params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Compare({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { lang: raw, ticker } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const stock = stockByTicker(ticker);
  if (!stock) notFound();
  const { amount, adjusted } = parseAmount((await searchParams).amount);
  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <Link href={`/${lang}`} className="text-sm text-mute hover:text-paper">← {t.back}</Link>
          <h1 className="mt-4 font-display text-4xl font-bold sm:text-5xl">{t.compareTitle(stock.ticker)}</h1>
          <p className="mt-3 max-w-2xl text-mute">{t.compareBody}</p>
          <TrackView event="visit_stock" />
          <ShareButton
            className="mt-4"
            path={`/${lang}/s/${stock.ticker}`}
            text={t.shareStockText(stock.ticker, stock.versions.length, issuersOf(stock))}
            copy={{ x: t.shareX, native: t.shareNative, copy: t.shareCopy, copied: t.shareCopied }}
          />
          <AmountPicker lang={lang} ticker={stock.ticker} amount={amount} presets={AMOUNTS} labels={{ amountLabel: t.amountLabel, amountCustom: t.amountCustom, amountGo: t.amountGo }} />
        </div>
        {/* On phones the answer comes first; the chart moves below the comparison. */}
        <div className="hidden lg:block">
          <Suspense fallback={<div className="skeleton h-[380px] rounded-xl" />}>
            <StockChart lang={lang} ticker={stock.ticker} name={stock.name} />
          </Suspense>
        </div>
      </div>
      {adjusted && <p className="mt-2 text-sm text-mute">{t.amountAdjusted(usd(lang, amount, 0))}</p>}
      <Suspense key={amount} fallback={<AskingJupiter lang={lang} />}>
        <CheckBody lang={lang} ticker={stock.ticker} amount={amount} />
      </Suspense>
      <div className="mt-12 lg:hidden">
        <Suspense fallback={<div className="skeleton h-[380px] rounded-xl" />}>
          <StockChart lang={lang} ticker={stock.ticker} name={stock.name} />
        </Suspense>
      </div>
      <Suspense fallback={<CurveLoading lang={lang} />}>
        <AmountCurve lang={lang} ticker={stock.ticker} amount={amount} />
      </Suspense>
    </>
  );
}

async function StockChart({ lang, ticker, name }: { lang: Lang; ticker: string; name: string }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const [initial, compare] = await Promise.all([getSeries(ticker, 1).catch(() => [] as [number, number][]), getCompare(ticker, now).catch(() => null)]);
  return (
    <FeaturedChart
      lang={lang}
      ticker={ticker}
      single
      initial={initial}
      estCloses={{ [ticker]: compare?.reference?.priceUsd ?? null }}
      tickers={[ticker]}
      names={{ [ticker]: name }}
      nextOpen={nyTime(lang, nextOpen(now))}
      copy={{ estClose: t.estCloseShort, check: t.checkTicker, ranges: t.ranges, loading: t.loading, kicker: t.priceKicker, vsEstClose: t.vsEstClose, nextOpen: t.nextOpen }}
    />
  );
}

async function CheckBody({ lang, ticker, amount }: { lang: Lang; ticker: string; amount: number }) {
  await connection();
  const t = dict(lang);
  const data = await getCheck(ticker, amount, new Date()).catch(() => null);
  if (!data) return <p className="mt-10 rounded-lg border border-line px-4 py-3 text-mute">{t.errorPrices}</p>;

  const { reference, market, best, ties, runnersUp, guard } = data;
  const bestSuspect = best?.mint ? isSuspect(guard.flags[best.mint]) : false;
  const closed = market === "closed";
  const gapWord = (g: number) => gapPhrase(lang, g);
  const extraFor = new Map(runnersUp.map((r) => [r.row.mint, r.extraUsd]));
  const maxExtra = Math.max(0.01, ...runnersUp.map((r) => r.extraUsd));
  const buyable = data.rows
    .filter((r) => r.quote.available)
    .sort((a, b) => (a.quote.costPerShareUsd ?? Infinity) - (b.quote.costPerShareUsd ?? Infinity));
  const blocked = data.rows.filter((r) => !r.quote.available);
  const feeBps = Math.max(0, ...buyable.map((r) => r.quote.tadashiFeeBps ?? 0));
  const controlsLine = (r: (typeof data.rows)[number]) =>
    r.controls
      ? [r.controls.canFreeze && t.ctrlFreeze, r.controls.canMoveAnyBalance && t.ctrlMove, r.controls.canPause && t.ctrlPause, r.controls.transferHookActive && t.ctrlHook]
          .filter(Boolean)
          .join(" · ") || t.ctrlNone
      : null;
  const blockedReason = (r: (typeof data.rows)[number]) =>
    r.blocked === "issuer-approval"
      ? { label: t.issuerOnly, hint: t.issuerOnlyHint }
      : r.blocked === "paused"
        ? { label: t.pausedLabel, hint: t.pausedHint }
        : r.quote.reason === "error"
          ? { label: t.quoteError, hint: t.quoteErrorHint }
          : { label: t.notOnJupiter, hint: t.notOnJupiterHint };

  return (
    <>
      <section className="rise mt-8 max-w-2xl rounded-xl border border-sol-purple/50 bg-sol-purple/10 px-5 py-4 shadow-[0_0_60px_-24px_var(--sol-purple)]">
        <p className="text-lg leading-relaxed">
          {best && best.quote.shares && best.quote.costPerShareUsd
            ? t.verdictBuy(usd(lang, amount, 0), best.symbol, best.issuer, shares(lang, best.quote.shares), usd(lang, best.quote.costPerShareUsd))
            : t.verdictNoBuy}
          {ties.length > 0 && <> {t.verdictTie(ties.map((x) => `${x.row.symbol} (${x.row.issuer})`).join(", "), usd(lang, ties[ties.length - 1].extraUsd), ties.length)}</>}
          {best?.costGapPct != null && closed && <> {t.verdictBuyGap(gapWord(best.costGapPct), usd(lang, Math.abs((amount * best.costGapPct) / 100)))}</>}
        </p>
        {bestSuspect && best && <p className="mt-2 text-sm text-amber-300">⚠ {t.verdictSuspect(best.symbol)}</p>}
        {closed && best?.costGapPct != null && Math.abs(best.costGapPct) >= 0.5 && (
          <p className="mt-2 text-sm text-mute">{t.driftNote(nyTime(lang, data.nextOpen))}</p>
        )}
      </section>

      {reference && (
        <section className="mt-8 border-l-2 border-sol-blue pl-4">
          <p className="text-sm text-mute">{t.closedAt(ticker)}</p>
          <p className="num mt-1 text-2xl font-medium">{usd(lang, reference.priceUsd)}</p>
          <p className="mt-1 text-sm text-mute">{nyTime(lang, new Date(reference.closeAt))}</p>
          <details className="mt-2 text-sm text-mute">
            <summary className="cursor-pointer text-sol-blue">{t.measuredHow}</summary>
            <p className="mt-2 max-w-xl">{t.measuredBody(reference.sampleSize)}</p>
          </details>
        </section>
      )}

      <ChecksPanel lang={lang} checks={guard.checks} blocked={blocked.length} />

      <section className="mt-10">
        <div className="hidden grid-cols-[1.5fr_1fr_1.1fr_1fr] gap-4 border-b border-line pb-3 text-xs uppercase tracking-wider text-mute sm:grid">
          <span>{t.issuer}</span>
          <span className="text-right">{t.youGet}</span>
          <span className="text-right">{t.costPerShare}</span>
          <span>{t.colVsClose}</span>
        </div>
        <ul>
          {buyable.map((r, idx) => {
            const q = r.quote;
            const isBest = best?.mint === r.mint;
            const extra = extraFor.get(r.mint);
            return (
              <li
                key={r.mint}
                className={isBest ? "beam my-2 rounded-lg border border-sol-green/30 bg-sol-green/[0.04] px-3 py-4 shadow-[0_0_40px_-18px_var(--sol-green)]" : "border-b border-line py-4"}
                style={isBest ? { ["--beam-color" as string]: "var(--sol-green)" } : undefined}
              >
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-[1.5fr_1fr_1.1fr_1fr] sm:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="num font-medium">{r.symbol}</span>
                      {isBest && <span className="rounded bg-sol-green/15 px-1.5 py-0.5 text-xs text-sol-green shadow-[0_0_14px_-4px_var(--sol-green)]">{t.cheapest}</span>}
                      {r.mint && isSuspect(guard.flags[r.mint]) && <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-xs text-amber-300">⚠ {t.flagBadge}</span>}
                    </p>
                    <p className="flex items-center gap-2 text-sm text-mute">
                      {r.issuer}
                      <Sparkline points={r.spark} width={72} height={20} className="hidden sm:inline" />
                    </p>
                  </div>
                  <p className="num text-right text-sm text-mute">
                    {q.shares ? <>{shares(lang, q.shares)} <span className="font-sans text-xs">{t.sharesUnit}</span></> : "—"}
                  </p>
                  <p className="num text-right text-lg">
                    <span className="mr-1 font-sans text-xs text-mute sm:hidden">{t.costPerShare}</span>
                    {q.costPerShareUsd ? usd(lang, q.costPerShareUsd) : "—"}
                  </p>
                  <div className="flex items-center gap-2">
                    {r.costGapPct != null ? <Gap value={r.costGapPct} emphasis={isBest} /> : <span className="num text-mute">—</span>}
                    <span className="text-xs text-mute sm:hidden">{t.colVsClose}</span>
                  </div>
                </div>
                {/* Cost bar: how much more this version costs than the lowest, for this amount. */}
                <div className="mt-3 flex items-center gap-3">
                  <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <span
                      className={`bar-grow absolute inset-y-0 left-0 rounded-full ${isBest ? "bg-sol-green shadow-[0_0_10px_var(--sol-green)]" : "bg-paper/50"}`}
                      style={{ width: isBest ? "100%" : `${Math.max(6, 100 - ((extra ?? 0) / maxExtra) * 60)}%`, animationDelay: `${idx * 90}ms` }}
                    />
                  </div>
                  <span className="num w-40 shrink-0 text-right text-xs text-mute">{isBest ? "" : extra != null ? t.vsBestShort(usd(lang, extra)) : ""}</span>
                </div>
                {r.mint && guard.flags[r.mint] && <FlagLines lang={lang} flags={guard.flags[r.mint]} />}
                {controlsLine(r) && <p className="mt-1 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {controlsLine(r)}</p>}
                <Details lang={lang} r={r} />
              </li>
            );
          })}
        </ul>

        {blocked.length > 0 && (
          <>
            <h3 className="mt-8 text-xs uppercase tracking-wider text-mute">{t.cantBuyTitle}</h3>
            <ul>
              {blocked.map((r) => {
                const why = blockedReason(r);
                return (
                  <li key={r.mint} className="border-b border-line py-4">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="num font-medium">{r.symbol}</span>
                      <span className="text-sm text-mute">{r.issuer}</span>
                      <span className="rounded bg-line px-1.5 py-0.5 text-xs text-paper">{why.label}</span>
                    </p>
                    <p className="mt-1 text-sm text-paper">{why.hint}</p>
                    {controlsLine(r) && <p className="mt-1 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {controlsLine(r)}</p>}
                    <Details lang={lang} r={r} />
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="mt-4 max-w-2xl text-xs text-mute">{t.quoteNote(feeBps ? feePct(feeBps) : null)}</p>
        <div className="mt-6"><ReceiptButton lang={lang} ticker={ticker} amount={amount} /></div>
      </section>
      <BuyPanel
        lang={lang}
        ticker={ticker}
        amount={amount}
        feeBps={feeBps}
        options={buyable
          .filter((r) => r.quote.shares && r.quote.costPerShareUsd)
          .map((r) => ({ symbol: r.symbol, issuer: r.issuer, mint: r.mint as string, shares: r.quote.shares as number, costPerShareUsd: r.quote.costPerShareUsd as number }))}
      />
    </>
  );
}

function FlagLines({ lang, flags }: { lang: Lang; flags: Flag[] }) {
  const t = dict(lang);
  const text = (f: Flag) =>
    f.kind === "peers" ? t.flagPeers(gapPhrase(lang, f.pct))
    : f.kind === "listed" ? t.flagListed(gapPhrase(lang, f.pct))
    : f.kind === "thin" ? t.flagThin(`${f.pct.toFixed(1)}%`)
    : t.flagFar(gapPhrase(lang, f.pct));
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-amber-300">
      {flags.map((f) => <li key={f.kind}>⚠ {text(f)}</li>)}
    </ul>
  );
}

/** Tadashi's own checks on this comparison, in plain words: what agreed and what to look at. */
function ChecksPanel({ lang, checks, blocked }: { lang: Lang; checks: CheckData["guard"]["checks"]; blocked: number }) {
  const t = dict(lang);
  const items: { status: "pass" | "warn" | "na"; text: string }[] = [
    { status: checks.peers, text: t.checkPeers[checks.peers] },
    { status: checks.listed, text: t.checkListed[checks.listed] },
    { status: checks.depth, text: t.checkDepth[checks.depth] },
    { status: checks.close, text: t.checkClose[checks.close] },
    { status: "pass", text: t.checkRules(blocked) },
  ];
  const icon = { pass: "✓", warn: "⚠", na: "·" } as const;
  const color = { pass: "text-sol-green", warn: "text-amber-300", na: "text-mute" } as const;
  return (
    <section className="mt-8 max-w-2xl rounded-xl border border-line bg-panel/60 px-5 py-4">
      <h2 className="text-xs uppercase tracking-wider text-mute">{t.checksTitle}</h2>
      <ul className="mt-3 space-y-1.5 text-sm">
        {items.map((it) => (
          <li key={it.text} className="flex gap-2">
            <span className={`w-4 shrink-0 text-center ${color[it.status]}`} aria-hidden>{icon[it.status]}</span>
            <span className={it.status === "warn" ? "text-amber-200" : "text-paper"}>{it.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-mute">{t.checksNote}</p>
    </section>
  );
}

/** The same versions at $50, $500 and $5,000: what the size of a buy does to the price per share. */
async function AmountCurve({ lang, ticker, amount }: { lang: Lang; ticker: string; amount: number }) {
  await connection();
  const t = dict(lang);
  const data = await getCurve(ticker, new Date()).catch(() => null);
  if (!data || data.rows.length === 0) return null;
  const { amounts, rows, lowest } = data;
  const sym = (mint: string | null) => rows.find((r) => r.mint === mint)?.symbol ?? null;
  const first = rows.find((r) => r.mint === lowest[0]);
  // A few cents apart is a tie (same rule as the verdict): the $50 leader still "leads" at an amount if it is that close.
  const leaders = amounts.map((a, i) => {
    const lead = rows.find((r) => r.mint === lowest[i]);
    const mine = first?.cells[i];
    const top = lead?.cells[i];
    if (first && mine && top && a * (mine.costPerShareUsd / top.costPerShareUsd - 1) < Math.max(0.25, a * 0.001)) return first.symbol;
    return sym(lowest[i]);
  });
  const sameLowest = leaders.every((x) => x && x === leaders[0]);
  const spread = first?.cells[0] && first.cells[amounts.length - 1]
    ? (first.cells[amounts.length - 1]!.costPerShareUsd / first.cells[0]!.costPerShareUsd - 1) * 100
    : null;
  return (
    <section className="rise mt-14">
      <h2 className="font-display text-2xl font-bold">{t.curveTitle}</h2>
      <p className="mt-2 max-w-2xl text-sm text-mute">{t.curveBody}</p>
      <p className="mt-3 max-w-2xl text-sm text-paper">
        {sameLowest && leaders[0]
          ? t.curveSame(leaders[0])
          : t.curveSwitch(amounts.map((a, i) => `${leaders[i] ?? "—"} (${usd(lang, a, 0)})`).join(", "))}
        {first && spread != null && Math.abs(spread) >= 0.01 && (
          <> {t.curveSpread(first.symbol, usd(lang, amounts[0], 0), usd(lang, amounts[amounts.length - 1], 0), `${spread > 0 ? "+" : "−"}${Math.abs(spread).toFixed(2)}%`)}</>
        )}
      </p>
      <div className="mt-5">
        <table className="w-full table-fixed text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wider text-mute">
              <th className="w-[30%] py-2 pr-2 text-left font-normal sm:pr-4">{t.issuer}</th>
              {amounts.map((a) => (
                <th key={a} className={`py-2 pl-2 text-right font-normal sm:pl-4 ${a === amount ? "text-paper" : ""}`}>
                  {usd(lang, a, 0)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.mint} className="border-b border-line">
                <td className="py-3 pr-2 sm:pr-4">
                  <span className="num font-medium">{r.symbol}</span>
                  <span className="block truncate text-[11px] text-mute sm:text-xs">{r.issuer}</span>
                </td>
                {r.cells.map((c, i) => (
                  <td key={i} className={`py-3 pl-2 text-right align-top sm:pl-4 ${amounts[i] === amount ? "bg-sol-purple/[0.06]" : ""}`}>
                    {c ? (
                      <>
                        <span className={`num block ${lowest[i] === r.mint ? "text-sol-green" : ""}`}>{usd(lang, c.costPerShareUsd)}</span>
                        {c.costGapPct != null && <span className="num block text-[11px] text-mute sm:text-xs">{pct(c.costGapPct)}</span>}
                        {lowest[i] === r.mint && <span className="mt-1 inline-block rounded bg-sol-green/15 px-1 py-0.5 text-[10px] text-sol-green">{t.curveLowest}</span>}
                      </>
                    ) : (
                      <span className="num text-mute">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-mute">{t.curvePerShare} · {t.colVsClose}</p>
    </section>
  );
}

function CurveLoading({ lang }: { lang: Lang }) {
  return (
    <div className="mt-14 space-y-3" aria-busy>
      <p className="text-sm text-mute">{dict(lang).curveLoading}</p>
      <div className="skeleton h-40 rounded-xl" />
    </div>
  );
}

function Details({ lang, r }: { lang: Lang; r: CheckData["rows"][number] }) {
  const t = dict(lang);
  const q = r.quote;
  return (
    <details className="mt-2 text-xs text-mute">
      <summary className="cursor-pointer hover:text-paper">{t.details}</summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>{t.listedPrice}</dt><dd className="num text-paper">{r.priceUsd ? usd(lang, r.priceUsd) : "—"}</dd>
        <dt>{t.volume}</dt><dd className="num text-paper">{compactUsd(lang, r.volume24hUsd ?? 0)}</dd>
        {q.available && <><dt>{t.impact}</dt><dd className="num text-paper">{q.priceImpactPct != null ? `${q.priceImpactPct.toFixed(2)}%` : "—"}</dd></>}
        {q.route.length > 0 && <><dt>{t.routeVia}</dt><dd className="text-paper">{q.route.join(" → ")}</dd></>}
        <dt>{t.mint}</dt>
        <dd>
          <span className="num break-all text-paper">{r.mint}</span>{" "}
          <a className="text-sol-blue hover:underline" href={`https://solscan.io/token/${r.mint}`} target="_blank" rel="noreferrer">{t.viewOnSolscan}</a>
        </dd>
      </dl>
    </details>
  );
}

/** While the real quotes are on their way: says what is being asked, and to whom. */
function AskingJupiter({ lang }: { lang: Lang }) {
  const t = dict(lang);
  return (
    <div className="mt-8 max-w-2xl space-y-3" aria-busy>
      <div className="beam rounded-xl border border-sol-purple/40 bg-sol-purple/10 px-5 py-4 shadow-[0_0_60px_-24px_var(--sol-purple)]">
        <p className="flex items-center gap-3 text-sm">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sol-purple opacity-70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sol-purple" />
          </span>
          {t.askingJupiter}
        </p>
        <p className="mt-1 pl-5 text-xs text-mute">{t.readingChain}</p>
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="skeleton h-14" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

function CompareSkeleton() {
  return (
    <div className="mt-8 space-y-4" aria-busy>
      <div className="skeleton h-24 max-w-2xl" />
      <div className="skeleton h-16 w-56" />
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-14" />)}
    </div>
  );
}
