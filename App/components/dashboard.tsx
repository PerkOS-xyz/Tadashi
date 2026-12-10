"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Gap } from "@/components/gap";
import { MarketGrid } from "@/components/market-grid";
import { Move } from "@/components/move";
import { Sparkline } from "@/components/sparkline";
import type { Board } from "@/lib/market-board";
import { useWallet, walletEnabled } from "@/lib/wallet-store";
import { dict, gapPhrase, shares, type Lang } from "@/lib/i18n";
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
  const changeOf = (ticker: string) => board?.rows.find((r) => r.ticker === ticker)?.change24hPct ?? null;
  const reduce = useReducedMotion();
  const current = result && result.address === address ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? false;

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">{t.dashTitle}</h1>
      <div className="relative flex rounded-lg border border-line bg-panel/60 p-1 text-sm" role="tablist">
        {(["basic", "expert"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => pick(v)}
            className={`relative rounded-md px-4 py-1.5 transition-colors duration-150 ${view === v ? "text-ink" : "text-mute hover:text-paper"}`}>
            {view === v && (
              <motion.span layoutId="view-pill" className="absolute inset-0 rounded-md bg-paper shadow-[0_0_20px_-4px_rgba(185,140,255,0.7)]" transition={{ type: "spring", stiffness: 500, damping: 36 }} aria-hidden />
            )}
            <span className="relative">{v === "basic" ? t.viewBasic : t.viewExpert}</span>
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
                <Link
                  href={`/${lang}/s/${m.ticker}`}
                  onPointerMove={spotMove}
                  style={{ ["--glow" as string]: (m.change24hPct ?? 0) >= 0 ? "var(--sol-green)" : "var(--down)" }}
                  className="spot flex items-center justify-between gap-3 overflow-hidden rounded-xl border border-line bg-panel/60 px-4 py-3 hover:bg-panel"
                >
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
        <section className="beam relative mt-8 overflow-hidden rounded-2xl border border-line bg-panel/80 p-6 shadow-[0_0_80px_-30px_var(--sol-purple)]">
          <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sol-purple/20 blur-3xl" aria-hidden />
          <p className="max-w-2xl text-lg">{t.dashNone}</p>
          <p className="num mt-3 text-4xl font-medium text-mute"><NumberFlow value={0} format={{ style: "currency", currency: "USD" }} /></p>
        </section>
        {market}
      </>
    );
  }

  const gapWord = (g: number) => gapPhrase(lang, g);
  // The portfolio's 24h move: each holding's move, weighted by its value now.
  const weighted = data.holdings.reduce(
    (acc, h) => {
      const c = changeOf(h.ticker);
      if (c == null || h.valueUsd == null) return acc;
      return { w: acc.w + h.valueUsd, sum: acc.sum + h.valueUsd * c };
    },
    { w: 0, sum: 0 },
  );
  const portfolioMove = weighted.w > 0 ? weighted.sum / weighted.w : null;
  const COLORS = ["#9945FF", "#14F195", "#03E1FF", "#DC1FFF", "#B98CFF", "#5FA4D6", "#F2EFFB", "#7CF5C4", "#FF5C7A", "#A19CB8"];
  const money = { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;
  const enter = (i: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.05, duration: 0.3, ease: [0.2, 0.7, 0.2, 1] as const } };

  return (
    <>
      {header}

      {/* Portfolio panel: total that counts up, 24h move, and the allocation bar growing by stock. */}
      <section className="beam relative mt-8 overflow-hidden rounded-2xl border border-line bg-panel/80 p-6 shadow-[0_0_80px_-30px_var(--sol-purple)]">
        <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sol-purple/20 blur-3xl" aria-hidden />
        <p className="text-sm text-mute">{t.dashTotalShort(data.holdings.length)}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-3">
          <span className="num text-4xl font-medium sm:text-5xl"><NumberFlow value={data.totalUsd} format={money} /></span>
          {portfolioMove != null && <Move value={portfolioMove} className="text-base" />}
        </p>
        <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
          {data.holdings.map((h, i) => (
            <span
              key={h.mint}
              className="bar-grow h-full"
              style={{ width: `${((h.valueUsd ?? 0) / (data.totalUsd || 1)) * 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${i * 60}ms`, boxShadow: `0 0 12px ${COLORS[i % COLORS.length]}66` }}
            />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
          {data.holdings.map((h, i) => (
            <li key={h.mint} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} aria-hidden />
              <span className="num text-paper">{h.symbol}</span>
              {(((h.valueUsd ?? 0) / (data.totalUsd || 1)) * 100).toFixed(0)}%
            </li>
          ))}
        </ul>
      </section>

      <AnimatePresence mode="wait" initial={false}>
        {view === "basic" ? (
          <motion.ul key="basic" className="mt-6 grid gap-3 sm:grid-cols-2" exit={reduce ? undefined : { opacity: 0, y: -6 }}>
            {data.holdings.map((h, i) => {
              const c = changeOf(h.ticker);
              return (
                <motion.li key={h.mint} {...enter(i)}>
                  <Link
                    href={`/${lang}/s/${h.ticker}`}
                    onPointerMove={spotMove}
                    style={{ ["--glow" as string]: (c ?? 0) >= 0 ? "var(--sol-green)" : "var(--down)" }}
                    className="spot group block overflow-hidden rounded-xl border border-line bg-panel/60 p-4 transition-colors duration-150 hover:bg-panel"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-2">
                        <span className="num grid h-8 w-8 place-items-center rounded-full border border-line bg-ink text-[10px]" style={{ boxShadow: `0 0 14px -4px ${COLORS[i % COLORS.length]}` }} aria-hidden>{h.ticker.slice(0, 2)}</span>
                        <span className="leading-tight">
                          <span className="num block font-medium">{h.symbol}</span>
                          <span className="block text-xs text-mute">{h.issuer}</span>
                        </span>
                      </span>
                      <Move value={c} className="text-xs" />
                    </div>
                    <p className="num mt-3 text-2xl">{h.valueUsd != null ? <NumberFlow value={h.valueUsd} format={money} /> : "—"}</p>
                    <p className="mt-1 text-sm text-mute">
                      {h.amount != null ? `${shares(lang, h.amount)} ${h.symbol}` : ""}
                      {h.market === "closed" && h.gapPct != null && <> · {t.dashGap(gapWord(h.gapPct))}</>}
                    </p>
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <span className="text-sm text-purple-light opacity-80 transition-opacity group-hover:opacity-100">{t.dashCheck} →</span>
                      <Sparkline points={sparkOf(h.ticker)} width={130} height={36} />
                    </div>
                  </Link>
                </motion.li>
              );
            })}
          </motion.ul>
        ) : (
          <motion.div key="expert" className="mt-6 overflow-x-auto rounded-xl border border-line" exit={reduce ? undefined : { opacity: 0, y: -6 }} {...enter(0)}>
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-panel/80 text-xs uppercase tracking-wider text-mute">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 font-normal">{t.colHolding}</th>
                  <th className="px-4 py-3 font-normal">24h</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colAmount}</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colPrice}</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colValue}</th>
                  <th className="px-4 py-3 font-normal">{t.colVsClose}</th>
                </tr>
              </thead>
              <tbody>
                {data.holdings.map((h, i) => (
                  <motion.tr key={h.mint} {...enter(i)} className="border-b border-line transition-colors duration-150 last:border-0 hover:bg-sol-purple/[0.06] hover:shadow-[inset_2px_0_0_var(--sol-purple)]">
                    <td className="px-4 py-3">
                      <Link href={`/${lang}/s/${h.ticker}`} className="hover:text-purple-light">
                        <span className="num font-medium">{h.symbol}</span> <span className="text-mute">{h.issuer}</span>
                      </Link>
                      <p className="num hidden break-all text-xs text-mute sm:block">{h.mint}</p>
                    </td>
                    <td className="px-4 py-3"><Sparkline points={sparkOf(h.ticker)} width={90} height={26} /></td>
                    <td className="num px-4 py-3 text-right">{h.amount != null ? shares(lang, h.amount) : "—"}</td>
                    <td className="num px-4 py-3 text-right">{h.priceUsd != null ? <NumberFlow value={h.priceUsd} format={money} /> : "—"}</td>
                    <td className="num px-4 py-3 text-right">{h.valueUsd != null ? <NumberFlow value={h.valueUsd} format={money} /> : "—"}</td>
                    <td className="px-4 py-3">{h.market === "closed" ? <Gap value={h.gapPct} /> : <Move value={changeOf(h.ticker)} className="text-xs" />}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        )}
      </AnimatePresence>

      {market}
    </>
  );
}

/** Moves the card's spotlight to the pointer. */
function spotMove(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

const noSubscribe = () => () => {};
function readPreview(): string | null {
  if (process.env.NODE_ENV !== "development") return null;
  return new URLSearchParams(window.location.search).get("preview");
}
function readStoredView(): string | null {
  try { return localStorage.getItem(VIEW_KEY); } catch { return null; }
}
