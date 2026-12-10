import Link from "next/link";
import { Move } from "@/components/move";
import { Sparkline } from "@/components/sparkline";
import type { Lang } from "@/lib/i18n";
import { dict } from "@/lib/i18n";
import type { BoardRow } from "@/lib/market-board";

/** A dense market grid: every card is a link to check that stock at your amount. */
export function MarketGrid({ lang, rows }: { lang: Lang; rows: BoardRow[] }) {
  const t = dict(lang);
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
      {rows.map((r, i) => (
        <li key={r.ticker} className="rise bg-ink" style={{ animationDelay: `${i * 30}ms` }}>
          <Link href={`/${lang}/s/${r.ticker}`} className="group flex h-full flex-col gap-2 p-4 transition-colors duration-150 hover:bg-panel">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-panel text-[9px] font-medium text-paper" aria-hidden>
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
              <span className="num text-lg">{r.price != null ? "$" + r.price.toFixed(2) : "—"}</span>
              <span className="text-xs text-purple-light opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                {t.checkArrow} →
              </span>
            </div>
            <span className="text-[11px] text-mute">{t.versionsOnSolana(r.versions)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
