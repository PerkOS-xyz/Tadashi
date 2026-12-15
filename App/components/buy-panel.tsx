"use client";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/components/track";
import { dict, feePct, shares, usd, type Lang } from "@/lib/i18n";
import { useWallet, walletEnabled } from "@/lib/wallet-store";

export interface BuyOption { symbol: string; issuer: string; mint: string; shares: number; costPerShareUsd: number }

/**
 * Buying, in the order a beginner needs it: what you need (wallet, USDC, SOL) before anything else, then the purchase
 * reviewed with a fresh price, then the wallet signature, then the result. Each step moves only on a real event.
 * Non-US only: the server enforces it and the user declares it.
 */
type Phase = "idle" | "preparing" | "review" | "signing" | "sending" | "confirmed" | "receipt-failed";
type Problem = null | "prepare" | "rejected" | "not-sent" | "uncertain" | "expired";
interface Prep { tx: string; requestId: string; shares: number | null; costPerShareUsd: number | null; at: number; mint: string }
interface Balances { address: string; usdc: number | null; sol: number | null }

const EASE = [0.2, 0.7, 0.2, 1] as const;
const QUOTE_MAX_AGE_MS = 40_000;
const LOW_SOL = 0.003;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const rejected = (e: unknown) => /reject|cancel|denied|declin|4001/i.test(e instanceof Error ? e.message : String(e));

export function BuyPanel({ lang, ticker, amount, feeBps = 0, options }: { lang: Lang; ticker: string; amount: number; feeBps?: number; options: BuyOption[] }) {
  const t = dict(lang);
  const router = useRouter();
  const wallet = useWallet();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const [mint, setMint] = useState(options[0]?.mint ?? "");
  const [picked, setPicked] = useState(false);
  const [flash, setFlash] = useState(0);
  const [declared, setDeclared] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<Problem>(null);
  const [prep, setPrep] = useState<Prep | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [bal, setBal] = useState<Balances | "loading" | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/geo").then((r) => r.json()).then((g) => { if (live) setBlocked(Boolean(g.buyBlocked)); }).catch(() => { if (live) setBlocked(false); });
    return () => { live = false; };
  }, []);

  // Balances of the connected wallet. Until they arrive for this address, the lines say "Checking…".
  const fetchBalances = useCallback(
    (address: string) =>
      fetch(`/api/holdings?owner=${address}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((h) => setBal({ address, usdc: h.usdc ?? null, sol: h.sol ?? null }))
        .catch(() => setBal({ address, usdc: null, sol: null })),
    [],
  );
  const recheck = () => { if (!wallet.address) return; setBal("loading"); fetchBalances(wallet.address); };
  useEffect(() => { if (wallet.address) fetchBalances(wallet.address); }, [wallet.address, fetchBalances]);

  // "Buy this one" on an issuer card links to #buy=<mint>: the card the user picked becomes the purchase.
  useEffect(() => {
    const pick = () => {
      const m = /^#buy=(.+)$/.exec(window.location.hash)?.[1];
      if (!m || !options.some((o) => o.mint === m)) return;
      setMint(m); setPicked(true); setPhase("idle"); setProblem(null); setPrep(null); setFlash((n) => n + 1);
      ref.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [options, reduce]);

  if (!walletEnabled || !options.length) return null;
  const choice = options.find((o) => o.mint === mint) ?? options[0];
  const b = bal && bal !== "loading" && bal.address === wallet.address ? bal : null;
  const usdcShort = b?.usdc != null ? Math.max(0, amount - b.usdc) : null;
  const needsUsdc = usdcShort != null && usdcShort > 0.000001;
  const lowSol = b?.sol != null && b.sol < LOW_SOL;
  const busy = phase === "preparing" || phase === "signing" || phase === "sending";

  const prepare = async () => {
    if (!wallet.address) return;
    setPhase("preparing"); setProblem(null); setSignature(null);
    track("buy_started");
    try {
      const res = await fetch("/api/buy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker, mint: choice.mint, amount, wallet: wallet.address, notUsPerson: true }),
      });
      const body = await res.json();
      if (!res.ok || !body.tx) throw new Error(body.error ?? "prepare failed");
      setPrep({ tx: body.tx, requestId: body.requestId, shares: body.shares ?? null, costPerShareUsd: body.costPerShareUsd ?? null, at: Date.now(), mint: choice.mint });
      setPhase("review");
    } catch {
      setPhase("idle"); setProblem("prepare");
    }
  };

  const makeReceipt = async (sig: string) => {
    setPhase("confirmed");
    for (let i = 0; i < 6; i++) {
      const r = await fetch("/api/receipts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker, amount, trade: { signature: sig, wallet: wallet.address, mint: choice.mint } }),
      }).catch(() => null);
      if (r?.ok) { const { id } = await r.json(); router.push(`/${lang}/r/${id}`); return; }
      if (r && r.status !== 409) break;
      await new Promise((ok) => setTimeout(ok, 2500));
    }
    setPhase("receipt-failed");
  };

  const sign = async () => {
    if (!prep || !wallet.address) return;
    // A price older than the transaction can live is not signed: ask again and show it again.
    if (Date.now() - prep.at > QUOTE_MAX_AGE_MS || prep.mint !== choice.mint) { await prepare(); setProblem("expired"); return; }
    setPhase("signing"); setProblem(null);
    let signedTx: string;
    try {
      signedTx = await wallet.signTransaction(prep.tx);
    } catch (e) {
      setPhase("review"); setProblem(rejected(e) ? "rejected" : "not-sent"); return;
    }
    setPhase("sending");
    const ex = await fetch("/api/buy/execute", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signedTx, requestId: prep.requestId }) }).catch(() => null);
    if (!ex) { setPhase("idle"); setProblem("uncertain"); setPrep(null); return; }
    const body = await ex.json().catch(() => ({}));
    if (!ex.ok || !body.signature) {
      if (body.signature) setSignature(body.signature);
      setPhase("idle"); setProblem(ex.status >= 500 ? "uncertain" : "not-sent"); setPrep(null); return;
    }
    setSignature(body.signature);
    track("buy_done");
    await makeReceipt(body.signature);
  };

  const copyAddress = async () => {
    if (!wallet.address) return;
    await navigator.clipboard.writeText(wallet.address).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 1600);
  };

  const fade = reduce ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -4 }, transition: { duration: 0.2, ease: EASE } };
  const stepAt = phase === "preparing" ? 0 : phase === "review" || phase === "signing" ? 1 : phase === "sending" ? 2 : phase === "confirmed" || phase === "receipt-failed" ? 3 : -1;
  const problemText = problem === "prepare" ? t.buyErrPrepare : problem === "rejected" ? t.buyErrRejected : problem === "not-sent" ? t.buyFailed : problem === "uncertain" ? t.buyErrUncertain : problem === "expired" ? t.buyExpired : null;

  return (
    <section ref={ref} id="buy" key={`buy-${flash}`} className={`${flash ? "pick-flash " : ""}relative mt-10 max-w-2xl scroll-mt-24 overflow-hidden rounded-xl border bg-panel/70 px-5 py-5 shadow-[0_0_60px_-30px_var(--sol-purple)] transition-colors duration-300 ${picked ? "border-sol-purple/70" : "border-line"}`}>
      <h2 className="font-display text-xl font-bold">{t.buyTitle}</h2>
      {blocked ? (
        <p className="mt-2 text-sm text-mute">{t.buyUsBlocked}</p>
      ) : (
        <>
          {/* Which token, said in words; picked from a card or changed here. */}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="block text-mute">{t.buyVersion}</span>
              <select value={choice.mint} onChange={(e) => { setMint(e.target.value); setPrep(null); setPhase("idle"); setProblem(null); }} disabled={busy}
                className="mt-1 w-full rounded-md border border-line bg-panel px-3 py-2 text-paper">
                {options.map((o) => <option key={o.mint} value={o.mint}>{o.symbol} · {o.issuer}</option>)}
              </select>
            </label>
            <div className="text-sm">
              <span className="block text-mute">{t.buyYouPay}</span>
              <p className="num mt-1 text-lg">{usd(lang, amount, amount < 10 ? 2 : 0)} <span className="font-sans text-sm text-mute">USDC</span></p>
              <p className="text-mute">
                {t.buyReviewGet} <NumberFlow className="num text-paper" value={choice.shares} format={{ maximumFractionDigits: choice.shares < 1 ? 4 : 2 }} /> {choice.symbol}
              </p>
            </div>
          </div>

          {/* What you need, before anything else. Each line changes only when its answer arrives. */}
          <h3 className="mt-5 text-xs uppercase tracking-wider text-mute">{t.buyNeedTitle}</h3>
          <ul className="mt-2 space-y-2 text-sm" aria-live="polite">
            <Need state={wallet.address ? "ok" : "todo"} reduce={reduce}>
              {wallet.address ? t.buyWalletOk(short(wallet.address)) : t.buyNeedWallet}
            </Need>
            <Need state={!wallet.address ? "todo" : bal === "loading" || !b ? "wait" : b.usdc == null ? "unknown" : needsUsdc ? "missing" : "ok"} reduce={reduce}>
              {t.buyNeedUsdc(usd(lang, amount, amount < 10 ? 2 : 0))}
              {wallet.address && (
                <span className="block text-xs text-mute">
                  {bal === "loading" || !b ? t.buyChecking : b.usdc == null ? t.buyUnknown : needsUsdc ? t.buyMissingUsdc(usd(lang, b.usdc), usd(lang, usdcShort ?? 0)) : t.buyHaveUsdc(usd(lang, b.usdc))}
                </span>
              )}
            </Need>
            <Need state={!wallet.address ? "todo" : bal === "loading" || !b ? "wait" : b.sol == null ? "unknown" : lowSol ? "warn" : "ok"} reduce={reduce}>
              {t.buyNeedSol}
              {wallet.address && (
                <span className="block text-xs text-mute">
                  {bal === "loading" || !b ? t.buyChecking : b.sol == null ? t.buyUnknown : lowSol ? t.buyLowSol(b.sol.toFixed(4)) : t.buyHaveSol(b.sol.toFixed(4))}
                </span>
              )}
            </Need>
          </ul>

          {!wallet.address && <p className="mt-3 text-xs text-mute">{t.buyNoWallet}</p>}

          {wallet.address && b && (needsUsdc || lowSol || b.usdc == null) && (
            <details className="group mt-3 rounded-lg border border-line px-3 py-2 text-sm" open={needsUsdc}>
              <summary className="cursor-pointer text-paper marker:text-mute">{t.buyHowFund}</summary>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-mute">
                <li>{t.buyHowFundSteps[0]}</li>
                <li>
                  {t.buyHowFundSteps[1]}
                  <span className="mt-1 flex items-center gap-2">
                    <code className="num break-all rounded bg-ink px-2 py-1 text-xs text-paper">{wallet.address}</code>
                    <button type="button" onClick={copyAddress} className="shrink-0 rounded border border-line px-2 py-1 text-xs text-paper hover:border-mute">{copied ? t.buyCopied : t.buyCopyAddress}</button>
                  </span>
                </li>
                <li>{t.buyHowFundSteps[2]}</li>
              </ol>
            </details>
          )}
          {wallet.address && b && (needsUsdc || lowSol || b.usdc == null) && (
            <button type="button" onClick={recheck} className="mt-2 text-sm text-sol-blue hover:underline">↻ {t.buyRecheck}</button>
          )}

          {/* The purchase, step by step. */}
          <AnimatePresence mode="wait" initial={false}>
            {phase === "review" && prep ? (
              <motion.div key="review" {...fade} className="mt-5 rounded-lg border border-sol-purple/50 bg-sol-purple/10 p-4">
                <p className="font-medium">{t.buyReviewTitle}</p>
                <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-mute">{t.buyReviewPay}</dt>
                  <dd className="num text-right">{usd(lang, amount, amount < 10 ? 2 : 0)} USDC</dd>
                  <dt className="text-mute">{t.buyReviewGet}</dt>
                  <dd className="num text-right">
                    {prep.shares != null ? <NumberFlow value={prep.shares} format={{ maximumFractionDigits: prep.shares < 1 ? 4 : 2 }} /> : "—"} {choice.symbol}
                  </dd>
                  <dt className="text-mute">{t.buyReviewPrice}</dt>
                  <dd className="num text-right">{prep.costPerShareUsd != null ? usd(lang, prep.costPerShareUsd) : "—"}</dd>
                </dl>
                {feeBps > 0 && <p className="mt-3 text-xs text-mute">{t.buyFee(feePct(feeBps), usd(lang, (amount * feeBps) / 10_000))}</p>}
                <p className="mt-1 text-xs text-mute">{t.buySlippage}</p>
                <label className="mt-4 flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5 accent-[var(--sol-purple)]" />
                  <span>{t.buyDeclare}</span>
                </label>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={sign} disabled={!declared}
                    className="rounded-md bg-sol-purple px-4 py-2.5 font-medium text-white transition-colors duration-150 hover:bg-sol-purple/85 disabled:cursor-not-allowed disabled:opacity-50">
                    {t.buySignButton}
                  </button>
                  <button type="button" onClick={() => { setPhase("idle"); setPrep(null); setProblem(null); }} className="text-sm text-mute hover:text-paper">{t.buyCancel}</button>
                </div>
              </motion.div>
            ) : phase === "idle" ? (
              <motion.div key="idle" {...fade} className="mt-5">
                {!wallet.address ? (
                  <button type="button" onClick={wallet.connect} className="rounded-md bg-sol-purple px-4 py-2.5 font-medium text-white hover:bg-sol-purple/85">{t.connect}</button>
                ) : (
                  <button type="button" onClick={prepare} disabled={needsUsdc || bal === "loading"}
                    className="rounded-md bg-sol-purple px-4 py-2.5 font-medium text-white transition-colors duration-150 hover:bg-sol-purple/85 disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-transparent disabled:text-mute">
                    {needsUsdc ? t.buyShortButton(usd(lang, usdcShort ?? 0)) : t.buyReviewButton}
                  </button>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* What went wrong, said plainly, next to what to do. */}
          <AnimatePresence>
            {problemText && (
              <motion.p key={problem} {...fade} role="status" className={`mt-3 rounded-md border px-3 py-2 text-sm ${problem === "uncertain" ? "border-amber-400/50 text-paper" : "border-line text-paper"}`}>
                {problemText}
                {problem === "uncertain" && signature && <> <a className="text-sol-blue hover:underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">{t.buyViewTx}</a></>}
              </motion.p>
            )}
          </AnimatePresence>

          {stepAt >= 0 && <Steps labels={t.buySteps} at={stepAt} failed={phase === "receipt-failed"} hint={phase === "signing" ? t.buySignHint : phase === "confirmed" ? t.buyMakingReceipt : null} reduce={reduce} ariaLabel={t.buyStepsLabel} />}

          {(phase === "confirmed" || phase === "receipt-failed") && (
            <motion.div {...fade} className="mt-4 text-sm">
              <p className="text-sol-green">{t.buyConfirmed(shares(lang, prep?.shares ?? choice.shares), choice.symbol)}</p>
              {signature && <a className="mt-1 block text-sol-blue hover:underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">{t.buyViewTx}</a>}
              {phase === "receipt-failed" && (
                <p className="mt-2">{t.buyReceiptFailed} <button type="button" onClick={() => signature && makeReceipt(signature)} className="text-sol-blue hover:underline">{t.buyRetryReceipt}</button></p>
              )}
            </motion.div>
          )}
        </>
      )}
      <p className="mt-4 text-xs text-mute">{t.buyNote}</p>
    </section>
  );
}

/** One requirement: a mark that changes when its answer arrives, and the words that say what it means. */
function Need({ state, reduce, children }: { state: "ok" | "todo" | "wait" | "missing" | "warn" | "unknown"; reduce: boolean | null; children: React.ReactNode }) {
  const mark = { ok: "✓", todo: "○", wait: "", missing: "!", warn: "!", unknown: "?" }[state];
  const tone = { ok: "border-sol-green/60 text-sol-green", todo: "border-line text-mute", wait: "border-sol-purple/60", missing: "border-down/70 text-down", warn: "border-amber-400/70 text-amber-300", unknown: "border-line text-mute" }[state];
  return (
    <li className="flex items-start gap-3">
      <span className={`relative mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] ${tone}`} aria-hidden>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={state} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? undefined : { scale: 0.4, opacity: 0 }} transition={{ duration: 0.18, ease: EASE }}>
            {state === "wait" ? <span className="block h-2.5 w-2.5 animate-spin rounded-full border border-sol-purple border-t-transparent motion-reduce:animate-none" /> : mark}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className={state === "missing" ? "text-paper" : ""}>{children}</span>
    </li>
  );
}

/** The purchase steps, top to bottom. A step is done only when its event happened; the active one says who acts. */
function Steps({ labels, at, failed, hint, reduce, ariaLabel }: { labels: string[]; at: number; failed: boolean; hint: string | null; reduce: boolean | null; ariaLabel: string }) {
  return (
    <ol className="mt-5 space-y-3" aria-label={ariaLabel} aria-live="polite">
      {labels.map((label, i) => {
        const state = failed && i === 3 ? "fail" : i < at ? "done" : i === at ? "active" : "todo";
        return (
          <li key={label} className="flex items-start gap-3" aria-current={state === "active" ? "step" : undefined}>
            <span className="relative flex flex-col items-center">
              <motion.span
                className={`grid h-7 w-7 place-items-center rounded-full border text-xs ${
                  state === "done" ? "border-sol-green bg-sol-green/15 text-sol-green" : state === "active" ? "border-2 border-sol-purple bg-sol-purple/20 text-paper" : state === "fail" ? "border-sol-magenta text-sol-magenta" : "border-line text-mute"
                }`}
                initial={false}
                animate={{ scale: state === "todo" ? 0.92 : 1 }}
                transition={{ duration: reduce ? 0 : 0.16, ease: EASE }}
              >
                {state === "done" ? "✓" : state === "fail" ? "!" : i + 1}
              </motion.span>
              {i < labels.length - 1 && (
                <span className="mt-1 h-4 w-px overflow-hidden bg-line">
                  <motion.span className="block h-full w-full origin-top bg-sol-green" initial={false} animate={{ scaleY: i < at ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.3, ease: EASE }} />
                </span>
              )}
            </span>
            <span className="pt-1 text-sm">
              <span className={state === "todo" ? "text-mute" : "text-paper"}>{label}</span>
              {state === "active" && hint && <span className="block text-xs text-mute">{hint}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
