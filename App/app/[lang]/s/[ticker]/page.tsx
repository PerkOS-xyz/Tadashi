import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { AmountPicker } from "@/components/amount-picker";
import { BuyPanel } from "@/components/buy-panel";
import { FeaturedChart } from "@/components/featured-chart";
import { Gap } from "@/components/gap";
import { ReceiptButton } from "@/components/receipt-button";
import { ShareButton } from "@/components/share-button";
import { TrackView } from "@/components/track";
import { ExpertOnly, ViewToggle } from "@/components/view-mode";
import { FollowButton } from "@/components/follow-button";
import { PendingDim } from "@/components/pending-dim";
import { ISSUER_FACTS_READ, issuerFacts, type IssuerFacts } from "@/lib/issuers";
import { groupHolders, holderText, roleText } from "@/lib/key-holders";
import { keyHolders } from "@/lib/key-holders-read";
import { AMOUNTS, getCheck, parseAmount, type CheckData } from "@/lib/check";
import { compareOnce, controlsOnce, getCompare, stockByTicker } from "@/lib/compare";
import { getCurve } from "@/lib/curve";
import { visitPace } from "@/lib/visitor";
import { isSuspect, type Flag } from "@/lib/guard";
import { overnightOpen } from "@/lib/market/nyse";
import { buyFact, chatText, issuerFact, priceFact, shortIssuer, summaryState, verdictText, xText } from "@/lib/summary";
import { getSeries } from "@/lib/market-board";
import { nextOpen } from "@/lib/market/nyse";
import { compactUsd, dict, dividendsAddedPct, feePct, gapPhrase, isLang, LOCALE, nyTime, pct, shares, usd, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { readChanges, watchInfo } from "@/lib/mint-watch-store";
import { isRestriction, mintChangeText } from "@/lib/mint-watch-text";

/** Buying needs the wallet SDK; without it, no "Buy this one" buttons. */
const walletEnabled = Boolean(process.env.NEXT_PUBLIC_DYNAMIC_ENV_ID);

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
    alternates: { canonical: path, languages: { en: `/en/s/${stock.ticker}`, es: `/es/s/${stock.ticker}`, pt: `/pt/s/${stock.ticker}`, ja: `/ja/s/${stock.ticker}` } },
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
  const query = await searchParams;
  const { amount, adjusted } = parseAmount(query.amount);
  // The three-amount table asks Jupiter for every token twice more, so it only loads when someone asks for it.
  const showCurve = query.amounts === "1";
  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <Link href={`/${lang}`} className="text-sm text-mute hover:text-paper">← {t.back}</Link>
          <h1 className="mt-3 font-display text-2xl font-bold sm:mt-4 sm:text-5xl">{t.compareTitle(stock.name)}</h1>
          <div className="mt-3"><FollowButton ticker={stock.ticker} labels={{ follow: t.followBtn, following: t.followingBtn, full: t.followFull }} /></div>
          <p className="mt-3 hidden max-w-2xl text-mute sm:block">{t.compareBody}</p>
          <TrackView event="visit_stock" />
          <AmountPicker lang={lang} ticker={stock.ticker} amount={amount} presets={AMOUNTS} labels={{ amountLabel: t.amountLabel, amountCustom: t.amountCustom, amountGo: t.amountGo }} />
        </div>
        {/* On phones the answer comes first; the chart moves below the comparison. */}
        <ExpertOnly>
          <div className="hidden lg:block">
            <Suspense fallback={<div className="skeleton h-[380px] rounded-xl" />}>
              <StockChart lang={lang} ticker={stock.ticker} name={stock.name} />
            </Suspense>
          </div>
        </ExpertOnly>
      </div>
      {adjusted && <p className="mt-2 text-sm text-mute">{t.amountAdjusted(usd(lang, amount, 0))}</p>}
      {/* No key on this boundary: a new amount loads in a transition and the last answer stays (dimmed) meanwhile. */}
      <PendingDim label={t.amountLoading} lang={lang}>
        <Suspense fallback={<AskingJupiter lang={lang} amount={amount} ticker={stock.ticker} />}>
          <CheckBody lang={lang} ticker={stock.ticker} amount={amount} />
        </Suspense>
      </PendingDim>
      <Suspense fallback={null}>
        <RuleChanges lang={lang} ticker={stock.ticker} />
      </Suspense>
      <WhatYouOwn lang={lang} issuers={stock.versions.map((v) => v.issuer)} />
      <Suspense fallback={null}>
        <KeyHolders lang={lang} ticker={stock.ticker} />
      </Suspense>
      <ViewToggle more={t.viewMore} less={t.viewLess} />
      <ExpertOnly force={showCurve}>
      <div className="mt-12 lg:hidden">
        <Suspense fallback={<div className="skeleton h-[380px] rounded-xl" />}>
          <StockChart lang={lang} ticker={stock.ticker} name={stock.name} />
        </Suspense>
      </div>
      <div id="amounts" className="scroll-mt-24">
        {showCurve ? (
          <Suspense fallback={<CurveLoading lang={lang} />}>
            <AmountCurve lang={lang} ticker={stock.ticker} amount={amount} />
          </Suspense>
        ) : (
          <p className="mt-10">
            <Link href={`/${lang}/s/${stock.ticker}?amount=${amount}&amounts=1#amounts`} className="rounded-md border border-line px-3 py-1.5 text-sm text-paper hover:border-mute">
              {t.curveShow} →
            </Link>
          </p>
        )}
      </div>
      </ExpertOnly>
    </>
  );
}

/** What changed in the rules of this stock's tokens, as seen by Tadashi's hourly watch (lib/mint-watch.ts). */
/** What each issuer's token is, from the issuers' own documents: closed by default, one tap to open. */
function WhatYouOwn({ lang, issuers }: { lang: Lang; issuers: string[] }) {
  const t = dict(lang);
  const facts = issuers.map(issuerFacts).filter((f): f is IssuerFacts => f !== null);
  if (!facts.length) return null;
  const read = new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(ISSUER_FACTS_READ));
  const rows: [string, keyof Pick<IssuerFacts, "what" | "vote" | "dividends" | "exit" | "who">][] = [[t.ownWhat, "what"], [t.ownVote, "vote"], [t.ownDividends, "dividends"], [t.ownExit, "exit"], [t.ownWho, "who"]];
  return (
    <section id="own" className="mt-10 scroll-mt-24">
      <h2 className="font-display text-xl font-bold">{t.ownTitle}</h2>
      <p className="mt-1 text-sm text-mute">{t.ownLead}</p>
      <div className="mt-3 space-y-2">
        {facts.map((f) => (
          <details key={f.issuer} className="group rounded-xl border border-line bg-panel/60 open:border-sol-purple/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm">
              <span><span className="font-medium text-paper">{f.issuer}</span> <span className="text-mute">· {f.what[lang].split(/[.,(]/)[0]}</span></span>
              <span aria-hidden className="text-mute transition-transform duration-200 group-open:rotate-45">+</span>
            </summary>
            <dl className="grid gap-x-4 gap-y-2 px-4 pb-4 text-sm sm:grid-cols-[9rem_1fr]">
              {rows.map(([label, k]) => (
                <div key={k} className="contents">
                  <dt className="text-xs uppercase tracking-wider text-mute sm:pt-0.5">{label}</dt>
                  <dd className="text-paper">{f[k][lang]}</dd>
                </div>
              ))}
              <dd className="text-xs text-mute sm:col-start-2">
                {f.sources.map((s, i) => <span key={s.href}>{i ? " · " : ""}<a href={s.href} target="_blank" rel="noopener noreferrer" className="text-sol-blue hover:underline">{s.label}</a></span>)}
              </dd>
            </dl>
          </details>
        ))}
      </div>
      <p className="mt-2 text-xs text-mute">{t.ownRead(read)}</p>
      <details className="group mt-4 rounded-xl border border-line bg-panel/60 open:border-sol-purple/40">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="font-medium text-paper">{t.vsTitle}</span>
          <span aria-hidden className="text-mute transition-transform duration-200 group-open:rotate-45">+</span>
        </summary>
        <div className="px-4 pb-4">
          <p className="text-xs text-mute">{t.vsLead}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-mute">
                  <th className="w-36 py-2 pr-3 font-normal" />
                  <th className="py-2 pr-3 font-normal">{t.vsCols[0]}</th>
                  <th className="py-2 font-normal">{t.vsCols[1]}</th>
                </tr>
              </thead>
              <tbody>
                {t.vsRows.map(([label, token, broker]) => (
                  <tr key={label} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-3 text-xs font-normal text-mute">{label}</th>
                    <td className="py-2 pr-3 text-paper">{token}</td>
                    <td className="py-2 text-paper">{broker}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  );
}

/** Who holds each of the issuer's keys, per token, grouped by holder. Read on Solana; hidden if nothing could be read. */
async function KeyHolders({ lang, ticker }: { lang: Lang; ticker: string }) {
  const t = dict(lang);
  const stock = stockByTicker(ticker);
  if (!stock) return null;
  const rows = await Promise.all(stock.versions.map(async (v) => ({ v, groups: groupHolders((await keyHolders(v.mint).catch(() => null)) ?? {}) })));
  if (!rows.some((r) => r.groups.length)) return null;
  const tone = (k: string) => (k === "single-key" ? "text-amber-300" : k === "multisig" ? "text-sol-green" : "text-paper");
  return (
    <section id="keys" className="mt-10 scroll-mt-24">
      <h2 className="font-display text-xl font-bold">{t.keysTitle}</h2>
      <p className="mt-1 max-w-2xl text-sm text-mute">{t.keysLead}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {rows.filter((r) => r.groups.length).map(({ v, groups }) => (
          <div key={v.mint} className="rounded-xl border border-line bg-panel/60 p-4 text-sm">
            <p><span className="font-medium text-paper">{shortIssuer(v.issuer)}</span> <span className="num text-xs text-mute">{v.symbol}</span></p>
            <ul className="mt-2 space-y-1.5">
              {groups.map((g) => (
                <li key={g.roles.join()}>
                  <span className="text-mute">{g.roles.map((r) => roleText(lang, r)).join(" · ")}:</span>{" "}
                  <span className={tone(g.holder.kind)}>{holderText(lang, g.holder)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-mute">{t.keysNote}</p>
    </section>
  );
}

async function RuleChanges({ lang, ticker }: { lang: Lang; ticker: string }) {
  await connection();
  const t = dict(lang);
  const stock = stockByTicker(ticker);
  if (!stock) return null;
  const [changes, watch] = await Promise.all([
    readChanges({ mints: new Set(stock.versions.map((v) => v.mint)), limit: 12 }).catch(() => []),
    watchInfo().catch(() => ({ since: null, last: null })),
  ]);
  if (!watch.since) return null;
  const day = (iso: string) => new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
  return (
    <section className="mt-10 max-w-2xl rounded-xl border border-line px-5 py-4">
      <h3 className="font-medium">{t.rulesTitle}</h3>
      {changes.length ? (
        <>
          <ul className="mt-3 space-y-2 text-sm">
            {changes.map((c, i) => (
              <li key={`${c.at}-${c.mint}-${c.field}-${i}`} className="rise flex gap-2" style={{ animationDelay: `${Math.min(i, 5) * 50}ms` }}>
                <span className={isRestriction(c) ? "text-amber-300" : "text-sol-blue"} aria-hidden>●</span>
                <span><span className="text-mute">{day(c.at)} · </span><span className="num">{c.symbol}</span> ({shortIssuer(c.issuer)}): {mintChangeText(lang, c)}.</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-mute">{t.rulesWatch(day(watch.since))}</p>
        </>
      ) : (
        <p className="mt-2 text-sm text-mute">✓ {t.rulesNone(day(watch.since))}</p>
      )}
    </section>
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
      copy={{ estClose: t.estCloseShort, check: t.checkTicker, ranges: t.ranges, loading: t.loading, unavailable: t.chartUnavailable, kicker: t.priceKicker, vsEstClose: t.vsEstClose, nextOpen: t.nextOpen }}
    />
  );
}

async function CheckBody({ lang, ticker, amount }: { lang: Lang; ticker: string; amount: number }) {
  await connection();
  const t = dict(lang);
  const now = new Date();
  const pace = await visitPace();
  const data = await getCheck(ticker, amount, now, pace).catch(() => null);
  if (!data) return <p className="mt-10 rounded-lg border border-line px-4 py-3 text-mute">{t.errorPrices}</p>;

  const { reference, market, best, ties, runnersUp, guard, summary } = data;
  // A repeated or automatic visit reads the saved copy: the page says so, and when its prices were read.
  const savedAt = pace === "saved" && data.quotedAt && now.getTime() - Date.parse(data.quotedAt) > 60_000 ? new Date(data.quotedAt) : null;
  const closed = market === "closed";
  const state = summaryState(summary);
  const extraFor = new Map(runnersUp.map((r) => [r.row.mint, r.extraUsd]));
  const buyable = data.rows
    .filter((r) => r.quote.available)
    .sort((a, b) => (a.quote.costPerShareUsd ?? Infinity) - (b.quote.costPerShareUsd ?? Infinity));
  // No quote arrived (a Jupiter timeout) is not a fact about the token: it gets its own group, apart from "can't buy".
  const unknown = data.rows.filter((r) => !r.quote.available && !r.blocked && (r.unread || r.quote.reason === "error"));
  const blocked = data.rows.filter((r) => !r.quote.available && !unknown.includes(r));
  const feeBps = Math.max(0, ...buyable.map((r) => r.quote.tadashiFeeBps ?? 0));
  // "Lowest right now" is only said when it is more than a tie.
  const showLowest = Boolean(best) && buyable.length > 1 && ties.length === 0;
  const night = closed ? overnightOpen(now) : null;
  const issuer = issuerFact(lang, summary);
  const price = priceFact(lang, summary);
  const path = `/${lang}/s/${ticker}?amount=${amount}`;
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
        : { label: t.notOnJupiter, hint: t.notOnJupiterHint };

  return (
    <>
      {/* The answer: one sentence, then three facts in a fixed order. Facts only; Tadashi doesn't say which one to buy. */}
      <section className="rise mt-8 max-w-2xl rounded-xl border border-sol-purple/50 bg-sol-purple/10 px-5 py-5 shadow-[0_0_60px_-24px_var(--sol-purple)]">
        <p className="text-xs text-mute">
          {closed ? t.marketClosed : t.marketOpen}
          {closed && <> · {t.nextOpen}: {nyTime(lang, data.nextOpen)}</>}
        </p>
        {closed && <p className="text-xs text-mute">{night ? t.overnight(nyTime(lang, night)) : t.overnightOn}</p>}
        {savedAt && <p className="mt-2 text-xs text-amber-200">{t.savedCopy(nyTime(lang, savedAt))}</p>}
        <p className="mt-3 font-display text-xl leading-snug sm:text-2xl">{verdictText(lang, summary)}</p>
        {state === "unknown" && (
          <a href={path} className="mt-3 inline-block rounded-md border border-line px-3 py-1.5 text-sm hover:border-mute">{t.retry}</a>
        )}
        <ol className="mt-5 space-y-4">
          <Fact n={1} q={t.factBuyQ} a={buyFact(lang, summary)} />
          {issuer && <Fact n={2} q={t.factIssuerQ} a={issuer} />}
          {price && (
            <Fact
              n={issuer ? 3 : 2}
              q={t.factPriceQ}
              a={price}
              note={reference ? `${t.closedAt(ticker)}: ${usd(lang, reference.priceUsd)} · ${nyTime(lang, new Date(reference.closeAt))}. ${t.estCloseNote}` : undefined}
            />
          )}
        </ol>
      </section>

      {/* One card per issuer, named the way people name them. Tags are facts, never "recommended". */}
      {buyable.length > 0 && (
        <section className="mt-10">
          <ul className="grid gap-3 lg:grid-cols-2">
            {buyable.map((r, i) => {
              const q = r.quote;
              const isBest = best?.mint === r.mint;
              const extra = extraFor.get(r.mint);
              const move = r.controls?.canMoveAnyBalance;
              return (
                <li key={r.mint} className="rise rounded-xl border border-line bg-panel/60 p-4" style={{ animationDelay: `${260 + Math.min(i, 3) * 50}ms` }}>
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-base font-medium">{t.theOne(shortIssuer(r.issuer))}</span>
                    <span className="num text-xs text-mute">{r.symbol}</span>
                    {showLowest && isBest && <span className="rounded bg-line px-1.5 py-0.5 text-[11px] text-mute">{t.cheapest}</span>}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <Tag tone="ok">✓ {t.tagBuy}</Tag>
                    {r.controls && <Tag tone={move ? "warn" : "plain"}>{move ? t.tagMove : t.tagNoMove}</Tag>}
                    {r.mint && isSuspect(guard.flags[r.mint]) && <Tag tone="warn">⚠ {t.flagBadge}</Tag>}
                  </p>
                  <p className="num mt-3 text-sm">{q.shares && q.costPerShareUsd ? t.cardLine(shares(lang, q.shares), usd(lang, q.costPerShareUsd)) : "—"}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-mute">
                    {r.costGapPct != null && <><Gap value={r.costGapPct} /> <span>{t.colVsClose}</span></>}
                    {!isBest && extra != null && extra >= 0.01 && <span className="num">· {t.vsBestShort(usd(lang, extra))}</span>}
                  </p>
                  <ShareLine lang={lang} ticker={ticker} r={r} />
                  {r.mint && guard.flags[r.mint] && <FlagLines lang={lang} flags={guard.flags[r.mint]} />}
                  {controlsLine(r) && <p className="mt-2 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {controlsLine(r)}</p>}
                  <Details lang={lang} r={r} />
                  {walletEnabled && r.mint && q.shares && q.costPerShareUsd && (
                    <a href={`#buy=${r.mint}`} className="mt-3 inline-block rounded-md border border-sol-purple/60 px-3 py-1.5 text-sm text-paper transition-colors hover:bg-sol-purple/15">{t.buyThisOne} →</a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BuyPanel
        lang={lang}
        ticker={ticker}
        amount={amount}
        feeBps={feeBps}
        options={buyable
          .filter((r) => r.quote.shares && r.quote.costPerShareUsd)
          .map((r) => ({ symbol: r.symbol, issuer: r.issuer, mint: r.mint as string, shares: r.quote.shares as number, costPerShareUsd: r.quote.costPerShareUsd as number }))}
      />

      {blocked.length > 0 && (
        <section className="mt-8">
          <h3 className="text-xs uppercase tracking-wider text-mute">{t.cantBuyTitle}</h3>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {blocked.map((r) => {
              const why = blockedReason(r);
              return (
                <li key={r.mint} className="rounded-xl border border-line p-4">
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-base font-medium">{t.theOne(shortIssuer(r.issuer))}</span>
                    <span className="num text-xs text-mute">{r.symbol}</span>
                  </p>
                  <p className="mt-2"><Tag tone="stop">{why.label}</Tag></p>
                  <p className="mt-2 text-sm text-paper">{why.hint}</p>
                  <ShareLine lang={lang} ticker={ticker} r={r} />
                  {controlsLine(r) && <p className="mt-2 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {controlsLine(r)}</p>}
                  <Details lang={lang} r={r} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {unknown.length > 0 && (
        <section className="mt-8">
          <h3 className="text-xs uppercase tracking-wider text-mute">{t.noQuoteTitle}</h3>
          <p className="mt-2 max-w-2xl text-sm text-mute">{t.quoteErrorHint}</p>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {unknown.map((r) => (
              <li key={r.mint} className="rounded-xl border border-line p-4">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-base font-medium">{t.theOne(shortIssuer(r.issuer))}</span>
                  <span className="num text-xs text-mute">{r.symbol}</span>
                </p>
                <p className="mt-2"><Tag tone="plain">{r.unread ? t.rulesUnread : t.quoteError}</Tag></p>
                <ShareLine lang={lang} ticker={ticker} r={r} />
                {controlsLine(r) && <p className="mt-2 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {controlsLine(r)}</p>}
                <Details lang={lang} r={r} />
              </li>
            ))}
          </ul>
          <a href={path} className="mt-3 inline-block rounded-md border border-line px-3 py-1.5 text-sm hover:border-mute">{t.retry}</a>
        </section>
      )}

      <ExpertOnly><p className="mt-6 max-w-2xl text-xs text-mute">{t.quoteNote(feeBps ? feePct(feeBps) : null)}</p></ExpertOnly>

      {/* Saving and sharing come after the answer and the options, not before them. */}
      <section className="mt-10 max-w-2xl rounded-xl border border-line px-5 py-4">
        <h3 className="font-medium">{t.saveTitle}</h3>
        <div className="mt-3"><ReceiptButton lang={lang} ticker={ticker} amount={amount} /></div>
        <p className="mt-4 text-xs text-mute">{t.shareThis}</p>
        <ShareButton
          className="mt-2"
          path={path}
          text={xText(lang, summary)}
          waText={chatText(lang, summary)}
          storyUrl={`/api/story/${lang}/${ticker}`}
          storyName={`tadashi-${ticker.toLowerCase()}.png`}
          copy={{ x: t.shareX, native: t.shareNative, copy: t.shareCopy, copied: t.shareCopied, wa: t.shareWa, waCopied: t.shareWaCopied, ig: t.shareIg, igSaved: t.shareIgSaved }}
        />
      </section>

      <ExpertOnly>
        <h2 className="mt-14 font-display text-2xl font-bold">{t.detailTitle}</h2>
        <ChecksPanel lang={lang} checks={guard.checks} blocked={blocked.length} quotes={buyable.length} />
      </ExpertOnly>
    </>
  );
}

function Fact({ n, q, a, note }: { n: number; q: string; a: string; note?: string }) {
  return (
    <li className="rise flex gap-3" style={{ animationDelay: `${60 + n * 50}ms` }}>
      <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-sol-purple/50 text-xs text-purple-light" aria-hidden>{n}</span>
      <div>
        <p className="font-medium">{q}</p>
        <p className="mt-0.5 text-paper/90">{a}</p>
        {note && <p className="mt-1 text-xs text-mute">{note}</p>}
      </div>
    </li>
  );
}

function Tag({ tone, children }: { tone: "ok" | "warn" | "stop" | "plain"; children: React.ReactNode }) {
  const cls = {
    ok: "border border-line text-paper",
    warn: "bg-amber-400/15 text-amber-300",
    stop: "bg-red-400/15 text-red-300",
    plain: "bg-line text-paper",
  }[tone];
  return <span className={`rounded px-1.5 py-0.5 text-xs ${cls}`}>{children}</span>;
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
function ChecksPanel({ lang, checks, blocked, quotes }: { lang: Lang; checks: CheckData["guard"]["checks"]; blocked: number; quotes: number }) {
  const t = dict(lang);
  const items: { status: "pass" | "warn" | "na"; text: string }[] = [
    { status: checks.peers, text: quotes === 0 ? t.checkPeersNone : t.checkPeers[checks.peers] },
    { status: checks.listed, text: t.checkListed[checks.listed] },
    { status: checks.depth, text: t.checkDepth[checks.depth] },
    { status: checks.close, text: t.checkClose[checks.close] },
    { status: "pass", text: t.checkRules(blocked) },
  ];
  const icon = { pass: "✓", warn: "⚠", na: "·" } as const;
  const color = { pass: "text-sol-green", warn: "text-amber-300", na: "text-mute" } as const;
  return (
    <section className="mt-5 max-w-2xl rounded-xl border border-line bg-panel/60 px-5 py-4">
      <h3 className="text-xs uppercase tracking-wider text-mute">{t.checksTitle}</h3>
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
  const data = await getCurve(ticker, new Date(), await visitPace()).catch(() => null);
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

/** How much of the real stock one token is, and, when the issuer adds dividends to balances, how much so far (read on the mint). */
function ShareLine({ lang, ticker, r }: { lang: Lang; ticker: string; r: CheckData["rows"][number] }) {
  const t = dict(lang);
  const added = dividendsAddedPct(lang, r.controls?.balanceMultiplier);
  return (
    <p className="mt-2 text-xs text-mute">
      <span className="text-paper">{t.oneShare(ticker)}</span>
      {added && <> · {t.dividendsAdded(added)}</>}
    </p>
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
        <dt>{t.volume}</dt><dd className="num text-paper">{r.volume24hUsd != null ? compactUsd(lang, r.volume24hUsd) : "—"}</dd>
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
function LoadingRow({ label, state, done = false }: { label: string; state: string; done?: boolean }) {
  return (
    <span className="flex items-baseline justify-between gap-3 text-sm">
      <span>{done && <span aria-hidden className="mr-1.5 text-sol-green">✓</span>}{label}</span>
      <span className={`num shrink-0 text-xs ${done ? "text-sol-green" : "text-mute"}`}>{state}</span>
    </span>
  );
}

/** Done when every token's rules have been read (the same read the check uses, once per request). */
async function RulesRead({ ticker, label, done }: { ticker: string; label: string; done: string }) {
  await connection();
  const stock = stockByTicker(ticker);
  await Promise.all((stock?.versions ?? []).map((v) => controlsOnce(v.mint).catch(() => null)));
  return <LoadingRow label={label} state={done} done />;
}

/** Done when the estimated close and the reference prices have been read. */
async function CloseRead({ ticker, label, done }: { ticker: string; label: string; done: string }) {
  await connection();
  await compareOnce(ticker, new Date()).catch(() => null);
  return <LoadingRow label={label} state={done} done />;
}

function AskingJupiter({ lang, amount, ticker }: { lang: Lang; amount: number; ticker: string }) {
  const t = dict(lang);
  const money = usd(lang, amount, amount < 10 ? 2 : 0);
  // The three things a check reads. The rules and the close each say "done" when their read really ends; the Jupiter
  // row stays in progress until the whole answer replaces this box, because the answer is what it was waiting for.
  return (
    <div className="mt-8 max-w-2xl" aria-busy role="status">
      <div className="rounded-xl border border-sol-purple/40 bg-sol-purple/10 px-5 py-4">
        <p className="flex items-center gap-3 text-sm text-paper">
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sol-purple/80 border-t-transparent motion-reduce:animate-none" aria-hidden />
          {t.checkingTitle(money)}
        </p>
        <ul className="mt-3 space-y-2">
          {t.loadingRows(money).map((row, i) => {
            const pending = <LoadingRow label={row} state={t.loadingNow} />;
            if (i === 1) return <li key={row}>{pending}</li>;
            return (
              <li key={row}>
                <Suspense fallback={pending}>
                  {i === 0 ? <RulesRead ticker={ticker} label={row} done={t.loadingDone} /> : <CloseRead ticker={ticker} label={row} done={t.loadingDone} />}
                </Suspense>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-mute">{t.loadingNote}</p>
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="skeleton mt-3 h-14" style={{ animationDelay: `${i * 120}ms` }} />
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
