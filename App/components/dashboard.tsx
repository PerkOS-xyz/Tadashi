"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Gap } from "@/components/gap";
import { MarketGrid } from "@/components/market-grid";
import { TokenScreener } from "@/components/token-screener";
import { Move } from "@/components/move";
import { ShareButton } from "@/components/share-button";
import { Sparkline } from "@/components/sparkline";
import type { Board } from "@/lib/market-board";
import { useWallet, walletEnabled } from "@/lib/wallet-store";
import { dict, gapPhrase, shares, type Lang } from "@/lib/i18n";
import type { HoldingsData } from "@/lib/holdings";
import { walletVerdict } from "@/lib/summary";
import type { TokenBoard } from "@/lib/token-board";
import { stockMatches, tokenMatches } from "@/lib/token-search";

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
  // Any wallet can be checked without connecting it: what an address holds is public on Solana.
  // It comes from ?wallet=<address> (a link someone shared) or from the field below.
  const fromUrl = useSyncExternalStore(noSubscribe, readWalletParam, () => null);
  const [typed, setTyped] = useState<string | null>(null); // "" means the pasted wallet was closed
  const pasted = typed === "" ? null : (typed ?? fromUrl);
  const own = !pasted;
  const address = pasted ?? wallet.address;
  const ready = Boolean(pasted) || wallet.ready;
  const [draft, setDraft] = useState("");
  const [badAddress, setBadAddress] = useState(false);
  const openWallet = (e: React.FormEvent) => {
    e.preventDefault();
    const a = draft.trim();
    if (!SOLANA_ADDRESS.test(a)) { setBadAddress(true); return; }
    setBadAddress(false);
    setTyped(a);
    try { window.history.replaceState(null, "", `?wallet=${a}`); } catch { /* the page still works without the link */ }
  };
  const closeWallet = () => {
    setTyped("");
    setDraft("");
    try { window.history.replaceState(null, "", window.location.pathname); } catch { /* same */ }
  };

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
  // Every stock token (one row per version), loaded when the Expert view is first opened.
  const [tokens, setTokens] = useState<TokenBoard | null>(null);
  useEffect(() => {
    if (view !== "expert") return;
    let live = true;
    const load = () => fetch("/api/tokens").then((r) => r.json()).then((b: TokenBoard) => { if (live && b.rows) setTokens(b); }).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => { live = false; clearInterval(id); };
  }, [view]);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "/" focuses the search, like most terminals.
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !/input|textarea/i.test(el.tagName) && !el.isContentEditable) { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const sparkOf = (ticker: string) => board?.rows.find((r) => r.ticker === ticker)?.spark ?? [];
  const changeOf = (ticker: string) => board?.rows.find((r) => r.ticker === ticker)?.change24hPct ?? null;
  const reduce = useReducedMotion();
  const current = result && result.address === address ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? false;

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-4xl font-bold sm:text-5xl">{own || !address ? t.dashTitle : t.dashOther(`${address.slice(0, 4)}…${address.slice(-4)}`)}</h1>
        {!own && <button type="button" onClick={closeWallet} className="mt-2 text-sm text-purple-light hover:underline">← {t.dashOtherClear}</button>}
        <ShareButton className="mt-3" path={`/${lang}/app`} text={t.shareDashText} copy={{ x: t.shareX, native: t.shareNative, copy: t.shareCopy, copied: t.shareCopied }} />
      </div>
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

  const q = query.trim();
  const search = (
    <div className="relative mt-6">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" aria-hidden>⌕</span>
      <input
        ref={searchRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.dashSearch}
        aria-label={t.dashSearch}
        className="w-full rounded-xl border border-line bg-panel/70 py-3 pl-10 pr-28 text-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-mute focus:border-sol-purple/60 focus:shadow-[0_0_28px_-10px_var(--sol-purple)]"
      />
      <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2 text-xs text-mute">
        {q ? (
          <button type="button" onClick={() => setQuery("")} className="rounded px-1.5 py-0.5 hover:bg-line hover:text-paper">{t.dashClear}</button>
        ) : (
          <kbd className="num rounded border border-line px-1.5 py-0.5 text-[10px]">/</kbd>
        )}
      </span>
    </div>
  );

  // What sits under the portfolio: Basic browses stocks, Expert screens every token.
  const stockRows = board ? board.rows.filter((r) => stockMatches(r.ticker, q)) : [];
  const movers = board && !q
    ? [...board.rows].filter((r) => r.change24hPct != null).sort((a, b) => Math.abs(b.change24hPct ?? 0) - Math.abs(a.change24hPct ?? 0)).slice(0, 3)
    : [];
  const explore =
    view === "expert" ? (
      tokens ? <TokenScreener lang={lang} rows={tokens.rows} query={q} /> : <div className="skeleton mt-10 h-96 rounded-xl" />
    ) : (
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
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl font-bold">{t.watchTitle}</h2>
            {q && board && <span className="num text-xs text-mute">{t.dashSearchCount(stockRows.length, board.rows.length)}</span>}
          </div>
          <div className="mt-4">
            {!board ? <div className="skeleton h-72 rounded-xl" /> : stockRows.length ? <MarketGrid lang={lang} rows={stockRows} /> : <p className="rounded-xl border border-line px-4 py-6 text-sm text-mute">{t.dashNoMatch(q)}</p>}
          </div>
        </section>
      </>
    );
  void tickers;

  const shell = (portfolio: React.ReactNode) => (
    <>
      {header}
      {search}
      {portfolio}
      {explore}
    </>
  );

  if (!ready) return shell(<div className="skeleton mt-6 h-24" />);
  if (!address) {
    return shell(
      <section className="beam relative mt-6 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-line bg-panel/80 p-6 shadow-[0_0_80px_-30px_var(--sol-purple)]">
        <p className="max-w-xl text-mute">{t.dashConnectFirst}</p>
        <button type="button" onClick={connect} className="btn-shine rounded-md bg-sol-purple px-4 py-2 font-medium text-white hover:bg-sol-purple/85">{t.connect}</button>
        <form onSubmit={openWallet} className="w-full border-t border-line pt-4">
          <label htmlFor="paste-wallet" className="block text-sm text-mute">{t.dashPaste}</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="paste-wallet"
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setBadAddress(false); }}
              placeholder={t.dashPastePlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="num min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:text-mute focus:border-sol-purple/60"
            />
            <button type="submit" className="rounded-md border border-line px-4 py-2 text-sm hover:border-mute">{t.dashPasteGo}</button>
          </div>
          {badAddress && <p className="mt-2 text-sm text-amber-300" role="alert">{t.dashPasteBad}</p>}
        </form>
      </section>,
    );
  }
  if (error) return shell(<p className="mt-6 rounded-lg border border-line px-4 py-3 text-mute">{t.errorWallet}</p>);
  if (!data) return shell(<><p className="mt-6 text-sm text-mute">{t.loadingWallet}</p><div className="skeleton mt-3 h-24" /></>);

  if (!data.holdings.length) {
    return shell(
      <section className="beam relative mt-6 overflow-hidden rounded-2xl border border-line bg-panel/80 p-6 shadow-[0_0_80px_-30px_var(--sol-purple)]">
        <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sol-purple/20 blur-3xl" aria-hidden />
        <p className="max-w-2xl text-lg">{own ? t.dashNone : t.dashEmpty}</p>
        <p className="num mt-3 text-4xl font-medium text-mute"><NumberFlow value={0} format={{ style: "currency", currency: "USD" }} /></p>
      </section>,
    );
  }

  const gapWord = (g: number) => gapPhrase(lang, g);
  // What the issuer can do with a held token, read from its mint. null: the mint could not be read right now.
  const issuerCan = (h: (typeof data.holdings)[number]) =>
    h.powers ? [h.powers.freeze && t.ctrlFreeze, h.powers.move && t.ctrlMove, h.powers.pause && t.ctrlPause].filter(Boolean).join(" · ") || t.ctrlNone : null;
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
  const held = data.holdings.filter((h) => tokenMatches({ ticker: h.ticker, stockName: h.ticker, symbol: h.symbol, issuer: h.issuer, mint: h.mint }, q) || stockMatches(h.ticker, q));

  return shell(
    <>
      {/* Portfolio panel: total that counts up, 24h move, and the allocation bar growing by stock. */}
      <section className="beam relative mt-6 overflow-hidden rounded-2xl border border-line bg-panel/80 p-6 shadow-[0_0_80px_-30px_var(--sol-purple)]">
        <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sol-purple/20 blur-3xl" aria-hidden />
        <p className="max-w-2xl font-display text-xl leading-snug sm:text-2xl">{walletVerdict(lang, data.holdings, own)}</p>
        <p className="mt-4 text-sm text-mute">{t.dashTotalShort(data.holdings.length)}</p>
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
            {held.map((h, i) => {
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
                    <p className="mt-3">
                      {h.powers
                        ? <span className={`rounded px-1.5 py-0.5 text-xs ${h.powers.move ? "bg-amber-400/15 text-amber-300" : "bg-line text-paper"}`}>{h.powers.move ? (own ? t.tagMove : t.tagMoveOther) : own ? t.tagNoMove : t.tagNoMoveOther}</span>
                        : <span className="rounded bg-line px-1.5 py-0.5 text-xs text-paper">{t.dashRulesUnread}</span>}
                    </p>
                    {issuerCan(h) && <p className="mt-2 text-xs text-mute"><span className="text-sol-magenta">{t.ctrlLine}:</span> {issuerCan(h)}</p>}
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
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-panel/80 text-xs uppercase tracking-wider text-mute">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 font-normal">{t.colHolding}</th>
                  <th className="px-4 py-3 font-normal">24h</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colAmount}</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colPrice}</th>
                  <th className="px-4 py-3 text-right font-normal">{t.colValue}</th>
                  <th className="px-4 py-3 font-normal">{t.colVsClose}</th>
                  <th className="px-4 py-3 font-normal">{t.colIssuerCan}</th>
                </tr>
              </thead>
              <tbody>
                {held.map((h, i) => (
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
                    <td className="px-4 py-3 text-xs text-paper">{issuerCan(h) ?? t.dashRulesUnread}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
  );
}

/** Moves the card's spotlight to the pointer. */
function spotMove(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

const noSubscribe = () => () => {};
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
function readWalletParam(): string | null {
  const a = new URLSearchParams(window.location.search).get("wallet") ?? "";
  return SOLANA_ADDRESS.test(a) ? a : null;
}
function readStoredView(): string | null {
  try { return localStorage.getItem(VIEW_KEY); } catch { return null; }
}
