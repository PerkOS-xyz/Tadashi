import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ReceiptSeal } from "@/components/receipt-seal";
import { ShareButton } from "@/components/share-button";
import { TrackView } from "@/components/track";
import { VerifyButton } from "@/components/verify-button";
import { dict, feePct, isLang, nyTime, shares, usd, type Lang } from "@/lib/i18n";
import { countStat } from "@/lib/partner";
import { canonical } from "@/lib/receipt";
import { visitPace } from "@/lib/visitor";
import { redisReceipts } from "@/lib/stores/redis";
import { buyFact, chatText, issuerFact, priceFact, summaryFromReceipt, type TokenPowers, verdictText, xText } from "@/lib/summary";

type Props = PageProps<"/[lang]/r/[id]">;

/** "Receipt: NVDA for $500" instead of the home page title when the link is shared. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, id } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const r = /^[0-9a-f]{12}$/.test(id) ? await redisReceipts.load(id).catch(() => null) : null;
  if (!r) return { robots: { index: false } };
  const b = r.body as unknown as Body;
  const title = t.receiptMetaTitle(b.ticker, usd(lang, b.amountUsd, 0));
  const description = verdictText(lang, summaryFromReceipt(b));
  return {
    title,
    description,
    alternates: { canonical: `/${lang}/r/${r.id}` },
    openGraph: { title, description, url: `/${lang}/r/${r.id}`, siteName: "Tadashi", type: "article" },
    twitter: { card: "summary_large_image", title, description },
    // Receipts are personal checks: shareable, but not for search results.
    robots: { index: false, follow: true },
  };
}

export default function ReceiptPage({ params, searchParams }: Props) {
  return (
    <main className="py-10 sm:py-14">
      <Suspense fallback={<div className="skeleton h-64 max-w-2xl" />}>
        <Receipt params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

interface Body {
  ticker: string; name?: string; market?: string; amountUsd: number; createdAt: string;
  best: { symbol: string; issuer: string; costPerShareUsd: number } | null;
  versions: { symbol: string; issuer: string; available: boolean; blocked: string | null; shares: number | null; costPerShareUsd: number | null; costGapPct: number | null; powers?: TokenPowers | null }[];
  trade: { signature: string; wallet: string } | null;
  tadashiFeeBps?: number;
}

async function Receipt({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await connection();
  const { lang: raw, id } = await params;
  const s = (await searchParams).s;
  await Promise.all([visitPace(), typeof s === "string" ? countStat(s, "visits") : null]);
  const lang: Lang = isLang(raw) ? raw : "en";
  const t = dict(lang);
  const r = /^[0-9a-f]{12}$/.test(id) ? await redisReceipts.load(id).catch(() => null) : null;
  if (!r) return <p className="text-mute">{t.receiptNotFound}</p>;
  const b = r.body as unknown as Body;
  const text = canonical(r.body);
  const sum = summaryFromReceipt(b);
  const share = chatText(lang, sum);
  const facts = [
    { q: t.factBuyQ, a: buyFact(lang, sum) },
    { q: t.factIssuerQ, a: issuerFact(lang, sum) },
    { q: t.factPriceQ, a: priceFact(lang, sum) },
  ].filter((f): f is { q: string; a: string } => Boolean(f.a));

  return (
    <>
      <Link href={`/${lang}/s/${b.ticker}?amount=${b.amountUsd}`} className="text-sm text-mute hover:text-paper">← {t.compareTitle(b.ticker)}</Link>
      <h1 className="mt-4 font-display text-3xl font-bold sm:text-4xl">{b.trade ? t.receiptTitleTrade : t.receiptTitle} <span className="num text-xl text-mute sm:text-2xl">#{r.id}</span></h1>
      {!b.trade && <p className="mt-2 text-sm text-mute">{t.receiptKindCheck}</p>}
      <p className="mt-3 text-lg">{t.receiptCheckOf(usd(lang, b.amountUsd, 0), b.ticker)}</p>
      <p className="text-sm text-mute">
        {t.receiptMadeAt} {nyTime(lang, new Date(b.createdAt))}
        {r.meta?.requestedBy && (
          <>
            {" · "}
            {t.requestedBy}{" "}
            <a className="text-sol-blue hover:underline" href={`https://x.com/${r.meta.requestedBy.handle}/status/${r.meta.requestedBy.postId}`} target="_blank" rel="noreferrer">@{r.meta.requestedBy.handle}</a>
          </>
        )}
      </p>

      {/* The receipt opens with what the check found, in the same words as the check page. */}
      <section className="mt-6 max-w-2xl rounded-xl border border-sol-purple/50 bg-sol-purple/10 px-5 py-5">
        <p className="font-display text-xl leading-snug sm:text-2xl">{verdictText(lang, sum)}</p>
        <ol className="mt-4 space-y-3">
          {facts.map((f, i) => (
            <li key={f.q} className="flex gap-3">
              <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-sol-purple/50 text-xs text-purple-light" aria-hidden>{i + 1}</span>
              <div>
                <p className="font-medium">{f.q}</p>
                <p className="mt-0.5 text-paper/90">{f.a}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-xs text-mute">{t.shareThis}</p>
        <ShareButton
          className="mt-2"
          path={`/${lang}/r/${r.id}`}
          text={xText(lang, sum)}
          waText={share}
          copy={{ x: t.shareX, native: t.shareNative, copy: t.shareCopy, copied: t.shareCopied, wa: t.shareWa, waCopied: t.shareWaCopied }}
        />
      </section>
      {b.tadashiFeeBps ? <p className="mt-3 max-w-2xl text-sm text-mute">{t.receiptFee(feePct(b.tadashiFeeBps))}</p> : null}

      {b.trade && (
        <p className="mt-4 text-sm">
          {t.receiptTrade}:{" "}
          <a className="num text-sol-blue hover:underline" href={`https://solscan.io/tx/${b.trade.signature}`} target="_blank" rel="noreferrer">{b.trade.signature.slice(0, 16)}…</a>
        </p>
      )}

      <ul className="mt-6 max-w-2xl text-sm">
        {b.versions.map((v) => (
          <li key={v.symbol + v.issuer} className="flex justify-between gap-4 border-b border-line py-2">
            <span><span className="num">{v.symbol}</span> <span className="text-mute">{v.issuer}</span></span>
            <span className="num text-mute">{v.available && v.costPerShareUsd ? `${shares(lang, v.shares ?? 0)} · ${usd(lang, v.costPerShareUsd)}` : "—"}</span>
          </li>
        ))}
      </ul>

      <p className="mt-8 max-w-2xl text-sm text-mute">{t.receiptPurpose}</p>
      <section className="mt-4 max-w-2xl rounded-xl border border-sol-magenta/40 bg-sol-magenta/[0.04] p-5 shadow-[0_0_50px_-24px_var(--sol-magenta)]">
        {/* Tadashi the Auditor signs the record, in his own voice. */}
        <div className="mb-6 flex items-center gap-4 border-b border-sol-magenta/20 pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crew/auditor-face.webp" alt="Tadashi · Auditor" width={56} height={56} className="h-14 w-14 rounded-full border-2 border-sol-magenta object-cover shadow-[0_0_22px_-4px_var(--sol-magenta)]" />
          <div>
            <p className="text-sm">{r.anchor ? t.auditorSaysAnchored(nyTime(lang, new Date(b.createdAt))) : t.auditorSays(nyTime(lang, new Date(b.createdAt)))}</p>
            <p className="num mt-1 text-xs uppercase tracking-[0.16em] text-sol-magenta">Tadashi · {t.auditorRole}</p>
          </div>
        </div>
        <ol className="relative space-y-6 pl-8">
          {/* The line of light joining the steps; brighter where the step is done. */}
          <span className="pointer-events-none absolute bottom-2 left-[11px] top-2 w-px bg-gradient-to-b from-sol-magenta via-sol-magenta/60 to-line" aria-hidden />
          <li className="relative">
            <span className="absolute -left-8 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-sol-magenta bg-ink text-[10px] text-sol-magenta shadow-[0_0_14px_-2px_var(--sol-magenta)]">1</span>
            <p className="text-sm font-medium">{t.stepHashed}</p>
            <p className="text-xs text-mute">{t.receiptFingerprint}</p>
            <div className="mt-2">
              <ReceiptSeal root={r.root} anchored={Boolean(r.anchor)} network={r.anchor?.network} labels={{ sealed: t.receiptFingerprint, anchored: r.anchor ? t.receiptAnchored(r.anchor.network) : "" }} />
            </div>
          </li>
          <li className="relative">
            <span className={`absolute -left-8 top-0.5 grid h-6 w-6 place-items-center rounded-full border bg-ink text-[10px] ${r.anchor ? "border-sol-magenta text-sol-magenta shadow-[0_0_14px_-2px_var(--sol-magenta)]" : "border-line text-mute"}`}>2</span>
            <p className="text-sm font-medium">{t.stepAnchored}</p>
            <p className="mt-1 text-sm">
              {r.anchor ? (
                <a className="text-sol-blue hover:underline" href={r.anchor.url} target="_blank" rel="noreferrer">{t.receiptAnchored(r.anchor.network)} ↗</a>
              ) : (
                <span className="text-mute">{t.receiptNotAnchored}</span>
              )}
            </p>
          </li>
          <li className="relative">
            <span className="absolute -left-8 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-line bg-ink text-[10px] text-mute">3</span>
            <p className="text-sm font-medium">{t.stepVerify}</p>
            <div className="mt-2">
              <VerifyButton text={text} root={r.root} anchor={r.anchor} labels={{ verify: t.receiptVerify, ok: t.receiptVerified, bad: t.receiptMismatch, chainOk: t.receiptChainOk, chainOkServer: t.receiptChainOkServer, chainBad: t.receiptChainBad, chainUnknown: t.receiptChainUnknown, chainBusy: t.receiptChainBusy, viewTx: t.buyViewTx }} />
            </div>
          </li>
        </ol>
        <details className="mt-3 text-xs text-mute">
          <summary className="cursor-pointer hover:text-paper">{t.receiptRaw}</summary>
          <pre className="num mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-panel p-3 text-paper">{text}</pre>
        </details>
      </section>

      <TrackView event="visit_receipt" />
    </>
  );
}
