"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { pct } from "@/lib/i18n";

interface Item { ticker: string; price: number | null; change24hPct: number | null }

/** The market at a glance: a slow loop of the tracked stocks, refreshed every 30 seconds, flashing what moved. */
export function TickerTape({ lang, initial, label }: { lang: string; initial: Item[]; label: string }) {
  const [items, setItems] = useState(initial);
  const [flash, setFlash] = useState<Record<string, "up" | "down">>({});
  const prev = useRef(new Map(initial.map((i) => [i.ticker, i.price])));

  useEffect(() => {
    const tick = async () => {
      const res = await fetch("/api/market").catch(() => null);
      const body = res?.ok ? await res.json() : null;
      if (!body?.rows) return;
      const next: Item[] = body.rows.map((r: Item) => ({ ticker: r.ticker, price: r.price, change24hPct: r.change24hPct }));
      const f: Record<string, "up" | "down"> = {};
      for (const n of next) {
        const before = prev.current.get(n.ticker);
        if (before != null && n.price != null && n.price !== before) f[n.ticker] = n.price > before ? "up" : "down";
        prev.current.set(n.ticker, n.price);
      }
      setItems(next);
      setFlash(f);
    };
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const row = (copy: string) => items.map((i) => {
    const c = i.change24hPct ?? 0;
    return (
      <Link key={`${copy}-${i.ticker}`} aria-hidden={copy === "b" ? true : undefined} tabIndex={copy === "b" ? -1 : undefined} href={`/${lang}/s/${i.ticker}`} className={`mx-1 flex items-center gap-2 rounded px-3 py-1.5 hover:bg-panel ${flash[i.ticker] === "up" ? "flash-up" : flash[i.ticker] === "down" ? "flash-down" : ""}`}>
        <span className="num text-xs font-medium">{i.ticker}</span>
        <span className="num text-xs text-paper">{i.price != null ? `$${i.price.toFixed(2)}` : "—"}</span>
        <span className={`num text-xs ${c > 0.05 ? "text-sol-green" : c < -0.05 ? "text-down" : "text-mute"}`}>{i.change24hPct != null ? pct(c) : ""}</span>
      </Link>
    );
  });
  return (
    <div className="flex items-center border-b border-line bg-panel/60" aria-label={label}>
      <span className="num z-10 hidden shrink-0 items-center gap-2 border-r border-line bg-panel px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-purple-light sm:flex">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
        {label}
      </span>
      <div className="overflow-hidden">
        <div className="tape">{row("a")}{row("b")}</div>
      </div>
    </div>
  );
}
