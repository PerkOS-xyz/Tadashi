"use client";
import { useState } from "react";
import { MarketGrid } from "@/components/market-grid";
import { dict, type Lang } from "@/lib/i18n";
import type { BoardRow } from "@/lib/market-board";

type Filter = "all" | "up" | "down";

/** The market grid with All / Gainers / Decliners, by the 24-hour move. */
export function FilteredGrid({ lang, rows }: { lang: Lang; rows: BoardRow[] }) {
  const t = dict(lang);
  const [filter, setFilter] = useState<Filter>("all");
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
      className={`rounded-md border px-3 py-1 text-xs transition-colors duration-150 ${filter === f ? "border-sol-purple/60 bg-sol-purple/15 text-paper" : "border-line text-mute hover:text-paper"}`}
    >
      {label} <span className="num text-mute">{count}</span>
    </button>
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {btn("all", t.filterAll, rows.length)}
        {btn("up", t.filterUp, rows.filter((r) => (r.change24hPct ?? 0) > 0).length)}
        {btn("down", t.filterDown, rows.filter((r) => (r.change24hPct ?? 0) < 0).length)}
      </div>
      <MarketGrid lang={lang} rows={shown} />
    </>
  );
}
