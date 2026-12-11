"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/components/track";
import { dict, feePct, shares, usd, type Lang } from "@/lib/i18n";
import { useWallet, walletEnabled } from "@/lib/wallet-store";

export interface BuyOption { symbol: string; issuer: string; mint: string; shares: number; costPerShareUsd: number }

type Step = "idle" | "preparing" | "signing" | "sending" | "done" | "failed";

/** Buy one version with the user's own wallet. Non-US only: the server enforces it and the user declares it. */
export function BuyPanel({ lang, ticker, amount, feeBps = 0, options }: { lang: Lang; ticker: string; amount: number; feeBps?: number; options: BuyOption[] }) {
  const t = dict(lang);
  const router = useRouter();
  const wallet = useWallet();
  const [mint, setMint] = useState(options[0]?.mint ?? "");
  const [declared, setDeclared] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [signature, setSignature] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [usdc, setUsdc] = useState<{ address: string; value: number | null } | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/geo").then((r) => r.json()).then((g) => { if (live) setBlocked(Boolean(g.buyBlocked)); }).catch(() => { if (live) setBlocked(false); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    const address = wallet.address;
    if (!address) return;
    let live = true;
    fetch(`/api/holdings?owner=${address}`).then((r) => r.json()).then((h) => { if (live) setUsdc({ address, value: h.usdc ?? null }); }).catch(() => {});
    return () => { live = false; };
  }, [wallet.address]);

  if (!walletEnabled || !options.length) return null;
  const choice = options.find((o) => o.mint === mint) ?? options[0];
  const balance = usdc && usdc.address === wallet.address ? usdc.value : null;
  const short = balance != null && balance < amount;
  const busy = step === "preparing" || step === "signing" || step === "sending";

  const buy = async () => {
    if (!wallet.address) return;
    setStep("preparing"); setSignature(null);
    track("buy_started");
    try {
      const res = await fetch("/api/buy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker, mint: choice.mint, amount, wallet: wallet.address, notUsPerson: declared }),
      });
      const prep = await res.json();
      if (!res.ok || !prep.tx) throw new Error(prep.error ?? "prepare failed");
      setStep("signing");
      const signedTx = await wallet.signTransaction(prep.tx);
      setStep("sending");
      const ex = await fetch("/api/buy/execute", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signedTx, requestId: prep.requestId }) });
      const exBody = await ex.json();
      if (!ex.ok || !exBody.signature) throw new Error(exBody.error ?? "execute failed");
      const sig = exBody.signature as string;
      setSignature(sig); setStep("done");
      track("buy_done");
      // The receipt of the buy: the server checks the transaction on chain before writing it.
      for (let i = 0; i < 6; i++) {
        const r = await fetch("/api/receipts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ticker, amount, trade: { signature: sig, wallet: wallet.address, mint: choice.mint } }),
        });
        if (r.ok) { const { id } = await r.json(); router.push(`/${lang}/r/${id}`); return; }
        if (r.status !== 409) break;
        await new Promise((ok) => setTimeout(ok, 2500));
      }
    } catch {
      setStep((s) => (s === "done" ? s : "failed"));
    }
  };

  return (
    <section className="relative mt-10 max-w-2xl overflow-hidden rounded-xl border border-line bg-panel/70 px-5 py-5 shadow-[0_0_60px_-30px_var(--sol-purple)]">
      <h2 className="font-display text-xl font-bold">{t.buyTitle}</h2>
      {blocked ? (
        <p className="mt-2 text-sm text-mute">{t.buyUsBlocked}</p>
      ) : !wallet.address ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-sm text-mute">{t.buyConnect}</p>
          <button type="button" onClick={wallet.connect} className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-mute">{t.connect}</button>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="block text-mute">{t.buyVersion}</span>
              <select value={choice.mint} onChange={(e) => setMint(e.target.value)} disabled={busy}
                className="mt-1 w-full rounded-md border border-line bg-panel px-3 py-2 text-paper">
                {options.map((o) => <option key={o.mint} value={o.mint}>{o.symbol} · {o.issuer} · {usd(lang, o.costPerShareUsd)}</option>)}
              </select>
            </label>
            <div className="text-sm">
              <span className="block text-mute">{t.buyYouPay}</span>
              <p className="num mt-1 text-lg">{usd(lang, amount, 0)} <span className="font-sans text-sm text-mute">USDC</span></p>
              <p className="text-mute">{t.buyYouGet(shares(lang, choice.shares), choice.symbol)}</p>
            </div>
          </div>
          {balance != null && <p className={`mt-3 text-sm ${short ? "text-paper" : "text-mute"}`}>{t.buyUsdc(usd(lang, balance))}{short && <> · {t.buyNotEnough}</>}</p>}
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} disabled={busy} className="mt-0.5 accent-[var(--sol-purple)]" />
            <span>{t.buyDeclare}</span>
          </label>
          <button type="button" onClick={buy} disabled={!declared || busy || short || step === "done"}
            className="btn-shine mt-4 rounded-md bg-sol-purple px-4 py-2 font-medium text-white transition-colors duration-150 hover:bg-sol-purple/85 disabled:cursor-not-allowed disabled:opacity-50">
            {step === "preparing" ? t.buyPreparing : step === "signing" ? t.buySigning : step === "sending" ? t.buySending : t.buyButton(choice.symbol)}
          </button>
          {step !== "idle" && (
            <ol className="mt-5 grid grid-cols-4 gap-2" aria-label={t.buyStepsLabel}>
              {t.buySteps.map((label, i) => {
                const at = step === "preparing" ? 0 : step === "signing" ? 1 : step === "sending" ? 2 : step === "done" ? 4 : -1;
                const state = step === "failed" ? "fail" : i < at ? "done" : i === at ? "active" : "todo";
                return (
                  <li key={label} className="flex flex-col items-center gap-1.5 text-center">
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-full border text-[11px] transition-all duration-300 ${
                        state === "done"
                          ? "border-sol-green bg-sol-green/15 text-sol-green shadow-[0_0_14px_-2px_var(--sol-green)]"
                          : state === "active"
                            ? "live-dot border-sol-purple bg-sol-purple/20 text-paper shadow-[0_0_18px_-2px_var(--sol-purple)]"
                            : state === "fail"
                              ? "border-down text-down"
                              : "border-line text-mute"
                      }`}
                    >
                      {state === "done" ? "✓" : i + 1}
                    </span>
                    <span className={`text-[11px] ${state === "todo" ? "text-mute" : "text-paper"}`}>{label}</span>
                  </li>
                );
              })}
            </ol>
          )}
          {step === "done" && <p className="mt-3 text-sm text-sol-green">{t.buyDone(shares(lang, choice.shares), choice.symbol)}</p>}
          {step === "failed" && <p className="mt-3 text-sm text-paper">{t.buyFailed}</p>}
          {signature && <a className="mt-1 block text-sm text-sol-blue hover:underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">{t.buyViewTx}</a>}
        </>
      )}
      {feeBps > 0 && <p className="mt-4 text-xs text-paper">{t.buyFee(feePct(feeBps), usd(lang, (amount * feeBps) / 10_000))}</p>}
      <p className="mt-2 text-xs text-mute">{t.buyNote}</p>
    </section>
  );
}
