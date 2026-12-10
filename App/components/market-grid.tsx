"use client";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Move } from "@/components/move";
import { Sparkline } from "@/components/sparkline";
import type { Lang } from "@/lib/i18n";
import { dict } from "@/lib/i18n";
import type { BoardRow } from "@/lib/market-board";

/**
 * A dense market grid. Each card is a link to check that stock; a spotlight follows the pointer in the color of
 * the stock's 24h move, and prices roll digit by digit when they change.
 */
export function MarketGrid({ lang, rows, flash = {}, tick = 0 }: { lang: Lang; rows: BoardRow[]; flash?: Record<string, "up" | "down">; tick?: number }) {
  const t = dict(lang);
  const reduce = useReducedMotion();
  const onMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line sm:grid-cols-3 lg:grid-cols-5">
      <AnimatePresence initial={false} mode="popLayout">
      {rows.map((r) => {
        const up = (r.change24hPct ?? 0) >= 0;
        return (
          <motion.li
            key={r.ticker}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
            className="reveal relative bg-ink outline outline-1 outline-line"
          >
            {flash[r.ticker] && <span key={`${r.ticker}-${tick}`} className={`pointer-events-none absolute inset-0 ${flash[r.ticker] === "up" ? "flash-up" : "flash-down"}`} aria-hidden />}
            <Link
              href={`/${lang}/s/${r.ticker}`}
              onPointerMove={onMove}
              style={{ ["--glow" as string]: up ? "var(--sol-green)" : "var(--down)" }}
              className="spot group flex h-full flex-col gap-2 p-4 transition-colors duration-150 hover:bg-panel"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="num grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-panel text-[9px] font-medium text-paper transition-shadow duration-200 group-hover:shadow-[0_0_14px_-2px_var(--glow)]"
                    aria-hidden
                  >
                    {r.ticker.slice(0, 2)}
                  </span>
                  <span className="min-w-0">
                    <span className="num block font-medium leading-tight">{r.ticker}</span>
                    <span className="block truncate text-[11px] text-mute">{r.name}</span>
                  </span>
                </span>
                <Move value={r.change24hPct} className="shrink-0 text-xs" />
              </div>
              <Sparkline points={r.spark} width={160} height={40} className="h-10 w-full" />
              <div className="flex items-baseline justify-between gap-2">
                <span className="num text-lg">
                  {r.price != null ? <NumberFlow value={r.price} format={{ style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> : "—"}
                </span>
                <span className="text-xs text-purple-light opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {t.checkArrow} →
                </span>
              </div>
              <span className="text-[11px] text-mute">{t.versionsOnSolana(r.versions)}</span>
            </Link>
          </motion.li>
        );
      })}
      </AnimatePresence>
    </ul>
  );
}
