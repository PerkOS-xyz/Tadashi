"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Gap } from "@/components/gap";
import { useWallet, walletEnabled } from "@/lib/wallet-store";
import { dict, gapPhrase, shares, usd, type Lang } from "@/lib/i18n";
import type { HoldingsData } from "@/lib/holdings";

type View = "basic" | "expert";
const VIEW_KEY = "tadashi-view";

export function Dashboard({ lang, tickers }: { lang: Lang; tickers: string[] }) {
  const t = dict(lang);
  if (!walletEnabled) return <p className="text-mute">{t.dashConnectFirst}</p>;
  return <Inner lang={lang} tickers={tickers} />;
}

function Inner({ lang, tickers }: { lang: Lang; tickers: string[] }) {
  const t = dict(lang);
  const wallet = useWallet();
  const { connect } = wallet;
  // Local development only: ?preview=<address> shows any wallet's dashboard without connecting it.
  const preview = useSyncExternalStore(noSubscribe, readPreview, () => null);
  const address = preview ?? wallet.address;
  const ready = Boolean(preview) || wallet.ready;

  const storedView = useSyncExternalStore(noSubscribe, readStoredView, () => null);
  const [chosen, setChosen] = useState<View | null>(null);
  const view: View = chosen ?? (storedView === "expert" ? "expert" : "basic");
  const pick = (v: View) => { setChosen(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };

  // Results are tagged with the address they belong to, so switching wallets never shows the old one's data.
  const [result, setResult] = useState<{ address: string; data: HoldingsData | null; error: boolean } | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    fetch(`/api/holdings?owner=${address}`)
      .then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: HoldingsData) => { if (live) setResult({ address, data: d, error: false }); })
      .catch(() => { if (live) setResult({ address, data: null, error: true }); });
    return () => { live = false; };
  }, [address]);
  const current = result && result.address === address ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? false;

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">{t.dashTitle}</h1>
      <div className="flex rounded-md border border-line p-0.5 text-sm" role="tablist">
        {(["basic", "expert"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => pick(v)}
            className={`rounded px-3 py-1 transition-colors duration-150 ${view === v ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}>
            {v === "basic" ? t.viewBasic : t.viewExpert}
          </button>
        ))}
      </div>
    </div>
  );

  if (!ready) return <>{header}<div className="skeleton mt-8 h-24" /></>;
  if (!address) {
    return (
      <>
        {header}
        <p className="mt-8 max-w-xl text-mute">{t.dashConnectFirst}</p>
        <button type="button" onClick={connect} className="mt-4 rounded-md bg-sol-purple px-4 py-2 font-medium text-white hover:bg-sol-purple/85">{t.connect}</button>
      </>
    );
  }
  if (error) return <>{header}<p className="mt-8 rounded-lg border border-line px-4 py-3 text-mute">{t.errorWallet}</p></>;
  if (!data) return <>{header}<p className="mt-8 text-sm text-mute">{t.loadingWallet}</p><div className="skeleton mt-3 h-24" /></>;

  const stocksList = (
    <p className="mt-3 flex flex-wrap gap-2">
      {tickers.map((tk) => (
        <Link key={tk} href={`/${lang}/s/${tk}`} className="num rounded-md border border-line px-2.5 py-1 text-sm hover:border-mute">{tk}</Link>
      ))}
    </p>
  );

  if (!data.holdings.length) {
    return (
      <>
        {header}
        <p className="mt-8 max-w-xl text-lg">{t.dashEmpty}</p>
        <p className="mt-6 text-sm text-mute">{t.dashEmptyCta}</p>
        {stocksList}
      </>
    );
  }

  const gapWord = (g: number) => gapPhrase(lang, g);

  return (
    <>
      {header}
      <p className="mt-8 max-w-2xl text-lg">{t.dashTotal(data.holdings.length, usd(lang, data.totalUsd))}</p>

      {view === "basic" ? (
        <ul className="mt-6 max-w-2xl space-y-3">
          {data.holdings.map((h) => (
            <li key={h.mint} className="rounded-lg border border-line px-4 py-3">
              <p>
                {h.amount != null && h.valueUsd != null ? t.dashHolding(shares(lang, h.amount), h.symbol, usd(lang, h.valueUsd)) : h.symbol}{" "}
                {h.market === "closed" && h.gapPct != null && <span className="text-mute">{t.dashGap(gapWord(h.gapPct))}</span>}
              </p>
              <Link href={`/${lang}/s/${h.ticker}`} className="mt-1 inline-block text-sm text-sol-purple hover:underline">{t.dashCheck} →</Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-mute">
              <tr className="border-b border-line">
                <th className="py-3 pr-4 font-normal">{t.colHolding}</th>
                <th className="py-3 pr-4 text-right font-normal">{t.colAmount}</th>
                <th className="py-3 pr-4 text-right font-normal">{t.colPrice}</th>
                <th className="py-3 pr-4 text-right font-normal">{t.colValue}</th>
                <th className="py-3 font-normal">{t.colVsClose}</th>
              </tr>
            </thead>
            <tbody>
              {data.holdings.map((h) => (
                <tr key={h.mint} className="border-b border-line">
                  <td className="py-3 pr-4">
                    <Link href={`/${lang}/s/${h.ticker}`} className="hover:text-sol-purple"><span className="num font-medium">{h.symbol}</span> <span className="text-mute">{h.issuer}</span></Link>
                    <p className="num break-all text-xs text-mute">{h.mint}</p>
                  </td>
                  <td className="num py-3 pr-4 text-right">{h.amount != null ? shares(lang, h.amount) : "—"}</td>
                  <td className="num py-3 pr-4 text-right">{h.priceUsd != null ? usd(lang, h.priceUsd) : "—"}</td>
                  <td className="num py-3 pr-4 text-right">{h.valueUsd != null ? usd(lang, h.valueUsd) : "—"}</td>
                  <td className="py-3">{h.market === "closed" ? <Gap value={h.gapPct} /> : <span className="num text-mute">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-10 text-sm text-mute">{t.dashEmptyCta}</p>
      {stocksList}
    </>
  );
}

const noSubscribe = () => () => {};
function readPreview(): string | null {
  if (process.env.NODE_ENV !== "development") return null;
  return new URLSearchParams(window.location.search).get("preview");
}
function readStoredView(): string | null {
  try { return localStorage.getItem(VIEW_KEY); } catch { return null; }
}
