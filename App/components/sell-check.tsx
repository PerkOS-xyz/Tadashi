"use client";
import { useState } from "react";
import { dict, usd, type Lang } from "@/lib/i18n";

type R = { state: "ok"; usdc: number; priceImpactPct: number | null } | { state: "no-route" | "paused" | "error" };

/** "Can I still sell?": a Jupiter quote for the whole holding, asked only when the person taps. Nothing is sent. */
export function SellCheck({ lang, mint, amount }: { lang: Lang; mint: string; amount: number }) {
  const t = dict(lang);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<R | null>(null);
  const ask = async () => {
    setBusy(true);
    const res = await fetch(`/api/sell-quote?mint=${mint}&amount=${amount}`).then((x) => x.json()).catch(() => ({ state: "error" }));
    setR(res as R); setBusy(false);
  };
  return (
    <div className="mt-2 text-xs">
      {!r ? (
        <button type="button" onClick={ask} disabled={busy} className="rounded border border-line px-2 py-1 text-paper hover:border-mute disabled:opacity-60">{busy ? t.sellAsking : t.sellAsk}</button>
      ) : (
        <p role="status" className={r.state === "ok" ? "text-paper" : "text-mute"}>
          {r.state === "ok" ? t.sellOk(usd(lang, r.usdc), r.priceImpactPct != null ? `${r.priceImpactPct.toFixed(2)}%` : "—") : r.state === "no-route" ? t.sellNoRoute : r.state === "paused" ? t.sellPaused : t.sellError}
        </p>
      )}
    </div>
  );
}
