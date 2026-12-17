"use client";
// Expert screener: every stock token on Solana in one sortable table, with issuer filters and the mint's powers.
import Link from "next/link";
import { useMemo, useState } from "react";
import NumberFlow from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import { Gap } from "@/components/gap";
import { compactUsd, dict, type Lang } from "@/lib/i18n";
import type { Access, TokenRow } from "@/lib/token-board";
import { tokenMatches } from "@/lib/token-search";

type SortKey = "volume" | "share" | "price" | "gap" | "token";

const ISSUER_COLOR: Record<string, string> = {
  xStocks: "#14F195",
  "Ondo Finance": "#03E1FF",
  "Backpack Securities": "#DC1FFF",
  Securitize: "#F5B544",
};
const colorOf = (issuer: string) => ISSUER_COLOR[issuer] ?? "#B98CFF";

export function TokenScreener({ lang, rows, sources, query }: { lang: Lang; rows: TokenRow[]; sources: string[]; query: string }) {
  const t = dict(lang);
  const reduce = useReducedMotion();
  const [issuer, setIssuer] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "volume", desc: true });
  const [copied, setCopied] = useState<string | null>(null);

  const issuers = useMemo(() => [...new Set(rows.map((r) => r.issuer))], [rows]);
  const topByStock = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows) {
      const cur = rows.find((x) => x.mint === m.get(r.ticker));
      if ((r.volume24hUsd ?? 0) > (cur?.volume24hUsd ?? 0)) m.set(r.ticker, r.mint);
    }
    return new Set(m.values());
  }, [rows]);

  const shown = useMemo(() => {
    const v = (r: TokenRow): number | string => {
      switch (sort.key) {
        case "volume": return r.volume24hUsd ?? -1;
        case "share": return r.volumeSharePct ?? -1;
        case "price": return r.priceUsd ?? -1;
        case "gap": return r.gapPct ?? -999;
        case "token": return r.symbol + r.issuer;
      }
    };
    return rows
      .filter((r) => tokenMatches(r, query))
      .filter((r) => !issuer || r.issuer === issuer)
      .filter((r) => !onlyOpen || r.access === "open")
      .sort((a, b) => {
        const x = v(a), y = v(b);
        const c = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
        return sort.desc ? -c : c;
      });
  }, [rows, query, issuer, onlyOpen, sort]);

  const totalVolume = rows.reduce((s, r) => s + (r.volume24hUsd ?? 0), 0);
  const approval = rows.filter((r) => r.access === "issuer-approval").length;

  const head = (key: SortKey, label: string, right = false) => (
    <th className={`px-3 py-3 font-normal ${right ? "text-right" : ""} ${key === "token" ? "sticky left-0 z-[2] bg-panel sm:static" : ""}`} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "token" }))}
        className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-paper ${sort.key === key ? "text-paper" : ""}`}
      >
        {label}
        <span className={`text-[9px] ${sort.key === key ? "opacity-100" : "opacity-30"}`} aria-hidden>{sort.key === key && !sort.desc ? "▲" : "▼"}</span>
      </button>
    </th>
  );

  const accessBadge = (a: Access) => {
    const map: Record<Access, [string, string]> = {
      open: [t.accessOpen, "border-sol-green/40 bg-sol-green/10 text-sol-green"],
      "issuer-approval": [t.accessApproval, "border-[#F5B544]/40 bg-[#F5B544]/10 text-[#F5B544]"],
      paused: [t.accessPaused, "border-down/40 bg-down/10 text-down"],
      unknown: [t.accessUnknown, "border-line text-mute"],
    };
    const [label, cls] = map[a];
    return <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${cls}`}>{label}</span>;
  };

  const copy = async (mint: string) => {
    try {
      await navigator.clipboard.writeText(mint);
      setCopied(mint);
      setTimeout(() => setCopied((c) => (c === mint ? null : c)), 1400);
    } catch { /* clipboard blocked */ }
  };

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t.screenerTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm text-mute">{t.screenerSub}</p>
        </div>
      </div>

      {/* Stat strip */}
      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {[
          [t.statTokens, <NumberFlow key="a" value={rows.length} />],
          [t.statIssuers, <NumberFlow key="b" value={issuers.length} />],
          [t.statVolume, compactUsd(lang, totalVolume)],
          [t.statApproval, <NumberFlow key="c" value={approval} />],
        ].map(([label, value], i) => (
          <div key={i} className="bg-panel/80 px-4 py-3">
            <dt className="text-[11px] uppercase tracking-wider text-mute">{label}</dt>
            <dd className="num mt-1 text-xl">{value}</dd>
          </div>
        ))}
      </dl>

      {/* Filters */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[null, ...issuers].map((iss) => {
          const on = issuer === iss;
          return (
            <button
              key={iss ?? "all"}
              type="button"
              aria-pressed={on}
              onClick={() => setIssuer(iss)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs transition-colors duration-150 ${on ? "border-sol-purple/60 bg-sol-purple/15 text-paper shadow-[0_0_18px_-6px_var(--sol-purple)]" : "border-line text-mute hover:text-paper"}`}
            >
              {iss && <span className="h-2 w-2 rounded-full" style={{ background: colorOf(iss), boxShadow: `0 0 8px ${colorOf(iss)}` }} aria-hidden />}
              {iss ?? t.allIssuers}
              <span className="num text-mute">{iss ? rows.filter((r) => r.issuer === iss).length : rows.length}</span>
            </button>
          );
        })}
        <label className="ml-auto inline-flex cursor-pointer select-none items-center gap-2 text-xs text-mute">
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} className="accent-[var(--sol-purple)]" />
          {t.onlyOpen}
        </label>
      </div>

      {/* Table */}
      <div className="mt-3 overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[1040px] text-left text-sm">
          <thead className="sticky top-0 bg-panel/95 text-[11px] text-mute backdrop-blur">
            <tr className="border-b border-line">
              {head("token", t.colToken)}
              {head("price", t.colPrice, true)}
              {head("gap", t.colVsClose)}
              {head("volume", t.colVolume, true)}
              {head("share", t.colShare)}
              <th className="px-3 py-3 font-normal uppercase tracking-wider">{t.colAccess}</th>
              <th className="px-3 py-3 font-normal uppercase tracking-wider">{t.colPowers}</th>
              <th className="px-3 py-3 font-normal uppercase tracking-wider">{t.colMint}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <motion.tr
                key={r.mint}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 12) * 0.02, duration: 0.25 }}
                className={`border-b border-line transition-colors duration-150 last:border-0 hover:bg-sol-purple/[0.06] hover:shadow-[inset_2px_0_0_var(--sol-purple)] ${r.liquid ? "" : "opacity-60"}`}
              >
                <td className="sticky left-0 z-[1] bg-ink px-3 py-2.5 sm:static sm:bg-transparent">
                  <Link href={`/${lang}/s/${r.ticker}`} className="group flex items-center gap-2.5">
                    <span
                      className="num grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-ink text-[10px]"
                      style={{ boxShadow: `0 0 14px -4px ${colorOf(r.issuer)}` }}
                      aria-hidden
                    >
                      {r.ticker.slice(0, 2)}
                    </span>
                    <span className="leading-tight">
                      <span className="num block whitespace-nowrap font-medium group-hover:text-purple-light">
                        {r.symbol}
                        {topByStock.has(r.mint) && <span className="ml-1.5 whitespace-nowrap align-middle text-[10px] font-normal text-sol-green" title={t.mostTraded}>●<span className="hidden sm:inline"> {t.mostTraded}</span></span>}
                      </span>
                      <span className="block max-w-[8.5rem] truncate text-xs text-mute sm:max-w-none sm:whitespace-normal">{r.issuer} · {r.stockName}</span>
                    </span>
                  </Link>
                </td>
                <td className="num px-3 py-2.5 text-right">{r.priceUsd != null ? <NumberFlow value={r.priceUsd} format={{ style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> : "—"}</td>
                <td className="px-3 py-2.5"><Gap value={r.gapPct} /></td>
                <td className="num px-3 py-2.5 text-right">
                  {r.volume24hUsd ? compactUsd(lang, r.volume24hUsd) : "—"}
                  {!r.liquid && <span className="block text-[10px] text-mute">{t.thin}</span>}
                </td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="relative h-1.5 w-24 overflow-hidden rounded-full bg-line" aria-hidden>
                      <span
                        className="bar-grow absolute inset-y-0 left-0 rounded-full"
                        style={{ width: `${r.volumeSharePct ?? 0}%`, background: colorOf(r.issuer), boxShadow: `0 0 10px ${colorOf(r.issuer)}88`, animationDelay: `${Math.min(i, 12) * 30}ms` }}
                      />
                    </span>
                    <span className="num w-10 text-right text-xs text-mute">{r.volumeSharePct != null ? `${r.volumeSharePct.toFixed(0)}%` : "—"}</span>
                  </span>
                </td>
                <td className="px-3 py-2.5">{accessBadge(r.access)}</td>
                <td className="px-3 py-2.5">
                  {r.powers ? (
                    <span className="flex gap-1">
                      {([
                        ["freeze", r.powers.freeze, t.powerFreeze, t.powerFreezeTip],
                        ["pause", r.powers.pause, t.powerPause, t.powerPauseTip],
                        ["move", r.powers.moveAny, t.powerMove, t.powerMoveTip],
                        ["hook", r.powers.hook, t.powerHook, t.powerHookTip],
                      ] as const)
                        .filter(([, on]) => on)
                        .map(([k, , label, tip]) => (
                          <span key={k} title={tip} className={`rounded border px-1.5 py-px text-[10px] ${k === "move" ? "border-down/40 text-down" : "border-line text-mute"}`}>{label}</span>
                        ))}
                    </span>
                  ) : (
                    <span className="text-mute">—</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-1.5">
                    <a href={`https://solscan.io/token/${r.mint}`} target="_blank" rel="noreferrer" title={t.viewOnSolscan} className="num whitespace-nowrap text-xs text-mute hover:text-sol-blue">
                      {r.mint.slice(0, 4)}…{r.mint.slice(-4)}
                    </a>
                    <button type="button" onClick={() => copy(r.mint)} title={t.copyMint} aria-label={t.copyMint} className="rounded px-1 text-xs text-mute hover:bg-line hover:text-paper">
                      {copied === r.mint ? "✓" : "⧉"}
                    </button>
                  </span>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="px-4 py-6 text-sm text-mute">{t.dashNoMatch(query)}</p>}
      </div>
      {sources.length > 0 && <p className="mt-2 text-xs text-mute">{t.screenerSource(sources.join(" · "))}</p>}
    </section>
  );
}
