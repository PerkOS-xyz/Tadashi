"use client";
import { useEffect, useState } from "react";
import { track } from "@/components/track";
import { dict, feePct, shares, usd, type Lang } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet-store";

type Quote = { state: "ok"; usdc: number; priceImpactPct: number | null } | { state: "no-route" | "paused" | "error" };
type Phase = "idle" | "preparing" | "review" | "signing" | "sending" | "done";
type Problem = null | "prepare" | "rejected" | "not-sent" | "uncertain" | "expired";
interface Prep { tx: string; requestId: string; usdc: number; feeBps: number; at: number; amount: number }

const QUOTE_MAX_AGE_MS = 40_000;
const rejected = (e: unknown) => /reject|cancel|denied|declin|4001/i.test(e instanceof Error ? e.message : String(e));

/**
 * "Can I still sell?" first: a Jupiter quote for the whole holding, asked only when the person taps. Then, when the
 * wallet shown is the one connected, the sale itself: a fresh price, the person's signature, the result. Same rules
 * and fee as buying; nothing is signed by Tadashi.
 */
export function SellCheck({ lang, mint, amount, symbol, owner }: { lang: Lang; mint: string; amount: number; symbol: string; owner: string | null }) {
  const t = dict(lang);
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState<Quote | null>(null);
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<Problem>(null);
  const [prep, setPrep] = useState<Prep | null>(null);
  const [declared, setDeclared] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const mine = Boolean(owner && wallet.address === owner);

  useEffect(() => {
    if (!q || q.state !== "ok" || blocked !== null) return;
    let live = true;
    fetch("/api/geo").then((r) => r.json()).then((g) => { if (live) setBlocked(Boolean(g.buyBlocked)); }).catch(() => { if (live) setBlocked(false); });
    return () => { live = false; };
  }, [q, blocked]);

  const ask = async () => {
    setBusy(true);
    const res = await fetch(`/api/sell-quote?mint=${mint}&amount=${amount}`).then((x) => x.json()).catch(() => ({ state: "error" }));
    setQ(res as Quote); setBusy(false);
  };

  const prepare = async (part: number) => {
    if (!wallet.address) return;
    setPhase("preparing"); setProblem(null); setSignature(null);
    track("sell_started");
    const sell = amount * part;
    try {
      const res = await fetch("/api/sell", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint, amount: sell, wallet: wallet.address, notUsPerson: true }) });
      const body = await res.json();
      if (!res.ok || !body.tx) throw new Error(body.error ?? "prepare failed");
      setPrep({ tx: body.tx, requestId: body.requestId, usdc: body.usdc, feeBps: body.tadashiFeeBps ?? 0, at: Date.now(), amount: sell });
      setPhase("review");
    } catch {
      setPhase("idle"); setProblem("prepare");
    }
  };

  const sign = async () => {
    if (!prep || !wallet.address) return;
    if (Date.now() - prep.at > QUOTE_MAX_AGE_MS) { await prepare(prep.amount / amount); setProblem("expired"); return; }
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
    if (body.signature) setSignature(body.signature);
    if (!ex.ok || !body.signature) { setPhase("idle"); setProblem(ex.status >= 500 ? "uncertain" : "not-sent"); setPrep(null); return; }
    track("sell_done");
    setPhase("done");
  };

  const problemText = problem === "prepare" ? t.buyErrPrepare : problem === "rejected" ? t.buyErrRejected : problem === "not-sent" ? t.sellFailed : problem === "uncertain" ? t.buyErrUncertain : problem === "expired" ? t.buyExpired : null;
  const btn = "rounded border border-line px-2 py-1 text-paper hover:border-mute disabled:opacity-60";

  if (!q) {
    return (
      <div className="mt-2 text-xs">
        <button type="button" onClick={ask} disabled={busy} className={btn}>{busy ? t.sellAsking : t.sellAsk}</button>
      </div>
    );
  }
  return (
    <div className="mt-2 space-y-2 text-xs">
      <p role="status" className={q.state === "ok" ? "text-paper" : "text-mute"}>
        {q.state === "ok" ? t.sellOk(usd(lang, q.usdc), q.priceImpactPct != null ? `${q.priceImpactPct.toFixed(2)}%` : "—") : q.state === "no-route" ? t.sellNoRoute : q.state === "paused" ? t.sellPaused : t.sellError}
      </p>
      {q.state === "ok" && phase !== "done" && (
        blocked ? <p className="text-mute">{t.sellUsBlocked}</p>
          : !mine ? (owner && wallet.address !== owner ? <p className="text-mute">{t.sellConnect}</p> : null)
          : phase === "review" || phase === "signing" ? (
            <div className="rounded-lg border border-sol-purple/40 bg-sol-purple/10 p-3">
              <p className="font-medium text-paper">{t.sellReviewTitle}</p>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                <dt className="text-mute">{t.sellYouSell}</dt><dd className="num text-right">{shares(lang, prep?.amount ?? 0)} {symbol}</dd>
                <dt className="text-mute">{t.sellYouGet}</dt><dd className="num text-right">{usd(lang, prep?.usdc ?? 0)} USDC</dd>
              </dl>
              {prep && prep.feeBps > 0 && <p className="mt-2 text-mute">{t.buyFee(feePct(prep.feeBps), usd(lang, (prep.usdc * prep.feeBps) / (10_000 - prep.feeBps)))}</p>}
              <p className="mt-1 text-mute">{t.sellSlippage}</p>
              <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} /> <span>{t.buyDeclare}</span></label>
              <div className="mt-2 flex items-center gap-3">
                <button type="button" onClick={sign} disabled={!declared || phase === "signing"} className="rounded bg-sol-purple px-3 py-1.5 text-white disabled:opacity-50">{t.buySignButton}</button>
                <button type="button" onClick={() => { setPhase("idle"); setPrep(null); setProblem(null); }} className="text-mute hover:text-paper">{t.buyCancel}</button>
              </div>
              {phase === "signing" && <p className="mt-2 text-paper">{t.buySignHint}</p>}
            </div>
          ) : phase === "sending" ? <p className="text-paper">{t.sellSending}</p>
          : (
            <div className="flex gap-2">
              <button type="button" onClick={() => prepare(1)} disabled={phase === "preparing"} className={btn}>{phase === "preparing" ? "…" : t.sellAll}</button>
              <button type="button" onClick={() => prepare(0.5)} disabled={phase === "preparing"} className={btn}>{t.sellHalf}</button>
            </div>
          )
      )}
      {phase === "done" && prep && <p className="text-sol-green">{t.sellDone(usd(lang, prep.usdc))}</p>}
      {problemText && <p className="text-amber-300" role="alert">{problemText}</p>}
      {signature && <a className="block text-sol-blue hover:underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">{t.buyViewTx}</a>}
    </div>
  );
}
