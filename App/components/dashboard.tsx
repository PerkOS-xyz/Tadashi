"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Gap } from "@/components/gap";
import { MarketGrid } from "@/components/market-grid";
import { Move } from "@/components/move";
import { Sparkline } from "@/components/sparkline";
import type { Board } from "@/lib/market-board";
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
  // The market is always shown: a dashboard is never an empty page.
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => fetch("/api/market").then((r) => r.json()).then((b: Board) => { if (live && b.rows) setBoard(b); }).catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => { live = false; clearInterval(id); };
  }, []);
  const sparkOf = (ticker: string) => board?.rows.find((r) => r.ticker === ticker)?.spark ?? [];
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

  const movers = board
    ? [...board.rows].filter((r) => r.change24hPct != null).sort((a, b) => Math.abs(b.change24hPct ?? 0) - Math.abs(a.change24hPct ?? 0)).slice(0, 3)
    : [];
  const market = (
    <>
      {movers.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs uppercase tracking-wider text-mute">{board?.market.status === "open" ? t.moversOpen : t.moversClosed}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-3">
            {movers.map((m) => (
              <li key={m.ticker}>
                <Link href={`/${lang}/s/${m.ticker}`} className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 hover:bg-panel">
                  <span>
                    <span className="num block font-medium">{m.ticker}</span>
                    <Move value={m.change24hPct} className="text-sm" />
                  </span>
                  <Sparkline points={m.spark} width={110} height={34} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-10">
        <h2 className="font-display text-2xl font-bold">{t.watchTitle}</h2>
        <div className="mt-4">{board ? <MarketGrid lang={lang} rows={board.rows} /> : <div className="skeleton h-72 rounded-xl" />}</div>
      </section>
    </>
  );
  void tickers;

  if (!data.holdings.length) {
    return (
      <>
        {header}
        <p className="mt-8 max-w-2xl text-lg">{t.dashNone}</p>
        {market}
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
              <div className="mt-2 flex items-center justify-between gap-3">
                <Link href={`/${lang}/s/${h.ticker}`} className="text-sm text-purple-light hover:underline">{t.dashCheck} →</Link>
                <Sparkline points={sparkOf(h.ticker)} width={110} height={30} />
              </div>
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

      {market}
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
