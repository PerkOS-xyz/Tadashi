"use client";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { useEffect, useState } from "react";

export interface PulseData {
  gap: { ticker: string; pct: number } | null; // biggest move of a token vs. its stock's estimated close
  tradesHour: number; // real DEX trades seen in the last hour (from the live feed sample)
  volumeHour: number; // their USD volume
  versions: number;
  issuers: number;
}

/** Live tiles with real numbers that count up once when they appear. */
export function MarketPulse({ lang, data, labels }: { lang: string; data: PulseData; labels: { title: string; gap: string; gapHint: string; trades: string; tradesHint: string; versions: string; versionsHint: string } }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOn(true), 150);
    return () => clearTimeout(id);
  }, []);
  const gapUp = (data.gap?.pct ?? 0) >= 0;
  return (
    <section>
      <h2 className="num flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-purple-light">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-sol-green" aria-hidden />
        {labels.title}
      </h2>
      <div className="mt-4 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
        <Link
          href={data.gap ? `/${lang}/s/${data.gap.ticker}` : `/${lang}`}
          className="beam group relative overflow-hidden rounded-xl border border-line bg-panel p-5"
          style={{ ["--beam-color" as string]: gapUp ? "var(--sol-green)" : "var(--down)" }}
        >
          <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-3xl" style={{ background: gapUp ? "rgba(20,241,149,0.18)" : "rgba(255,92,122,0.18)" }} aria-hidden />
          <p className="text-xs text-mute">{labels.gap}</p>
          <p className="mt-2 flex items-baseline gap-3">
            <span className="num text-2xl font-medium">{data.gap?.ticker ?? "—"}</span>
            <span className={`num text-4xl font-medium ${gapUp ? "text-sol-green" : "text-down"}`}>
              <NumberFlow value={on && data.gap ? data.gap.pct / 100 : 0} format={{ style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "always" }} />
            </span>
          </p>
          <p className="mt-2 text-xs text-mute">{labels.gapHint} →</p>
        </Link>
        <div className="relative overflow-hidden rounded-xl border border-line bg-panel p-5">
          <p className="text-xs text-mute">{labels.trades}</p>
          <p className="num mt-2 text-4xl font-medium">
            <NumberFlow value={on ? data.tradesHour : 0} />
          </p>
          <p className="mt-2 text-xs text-mute">{labels.tradesHint}</p>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-line bg-panel p-5">
          <p className="text-xs text-mute">{labels.versions}</p>
          <p className="num mt-2 text-4xl font-medium">
            <NumberFlow value={on ? data.versions : 0} />
          </p>
          <p className="mt-2 text-xs text-mute">{labels.versionsHint}</p>
        </div>
      </div>
    </section>
  );
}
