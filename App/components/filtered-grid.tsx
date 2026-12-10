"use client";
import { useEffect, useRef, useState } from "react";
import { MarketGrid } from "@/components/market-grid";
import { RefreshRing } from "@/components/refresh-ring";
import { dict, type Lang } from "@/lib/i18n";
import type { BoardRow } from "@/lib/market-board";

type Filter = "all" | "up" | "down";
const EVERY = 30_000;

/**
 * The live market grid: refreshes every 30 s from /api/market, flashes the cards whose price moved, and filters by
 * the 24-hour move (All / Gainers / Decliners).
 */
export function FilteredGrid({ lang, rows: initial }: { lang: Lang; rows: BoardRow[] }) {
  const t = dict(lang);
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [flash, setFlash] = useState<Record<string, "up" | "down">>({});
  const [at, setAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const prev = useRef(new Map(initial.map((r) => [r.ticker, r.price])));

  useEffect(() => {
    const load = async () => {
      const res = await fetch("/api/market").catch(() => null);
      const body = res?.ok ? await res.json() : null;
      if (!Array.isArray(body?.rows)) return;
      const f: Record<string, "up" | "down"> = {};
      for (const r of body.rows as BoardRow[]) {
        const before = prev.current.get(r.ticker);
        if (before != null && r.price != null && r.price !== before) f[r.ticker] = r.price > before ? "up" : "down";
        prev.current.set(r.ticker, r.price);
      }
      setRows(body.rows);
      setFlash(f);
      setTick((n) => n + 1);
      setAt(Date.now());
    };
    const first = setTimeout(() => setAt(Date.now()), 0);
    const id = setInterval(load, EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const shown =
    filter === "all"
      ? rows
      : rows
          .filter((r) => (filter === "up" ? (r.change24hPct ?? 0) > 0 : (r.change24hPct ?? 0) < 0))
          .sort((a, b) => (filter === "up" ? (b.change24hPct ?? 0) - (a.change24hPct ?? 0) : (a.change24hPct ?? 0) - (b.change24hPct ?? 0)));
  const btn = (f: Filter, label: string, count: number) => (
    <button
      key={f}
      type="button"
      onClick={() => setFilter(f)}
      aria-pressed={filter === f}
      className={`rounded-md border px-3 py-1 text-xs transition-colors duration-150 ${filter === f ? "border-sol-purple/60 bg-sol-purple/15 text-paper shadow-[0_0_18px_-6px_var(--sol-purple)]" : "border-line text-mute hover:text-paper"}`}
    >
      {label} <span className="num text-mute">{count}</span>
    </button>
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {btn("all", t.filterAll, rows.length)}
          {btn("up", t.filterUp, rows.filter((r) => (r.change24hPct ?? 0) > 0).length)}
          {btn("down", t.filterDown, rows.filter((r) => (r.change24hPct ?? 0) < 0).length)}
        </div>
        <RefreshRing at={at} every={EVERY} label={t.updated} />
      </div>
      <MarketGrid lang={lang} rows={shown} flash={flash} tick={tick} />
    </>
  );
}
