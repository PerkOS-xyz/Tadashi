"use client";
import { isLang, LOCALE } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import NumberFlow from "@number-flow/react";
import { Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Range = "1d" | "1w" | "1m" | "3m";
const RANGES: Range[] = ["1d", "1w", "1m", "3m"];

/** The featured stock: price history with periods, and the estimated last close as a dashed blue line. */
export function FeaturedChart(props: {
  lang: string;
  ticker: string;
  initial: [number, number][];
  estCloses: Record<string, number | null>;
  copy: { estClose: string; check: string; ranges: Record<Range, string>; loading: string; unavailable: string; kicker: string; vsEstClose: string; nextOpen: string };
  tickers: string[];
  names: Record<string, string>;
  nextOpen: string;
  /** On a stock's own page: no stock switcher and no "check" button. */
  single?: boolean;
}) {
  const { lang, initial, estCloses, copy, tickers, names } = props;
  // Unique per chart: the stock page renders one for phones and one for desktop, and SVG ids must not repeat.
  const gid = `fc-${useId().replace(/:/g, "")}`;
  const [ticker, setTicker] = useState(props.ticker);
  const [range, setRange] = useState<Range>("1d");
  const [cache, setCache] = useState<Record<string, [number, number][]>>({ [`${props.ticker}:1d`]: initial });
  const key = `${ticker}:${range}`;
  const points = cache[key];

  useEffect(() => {
    if (cache[key]) return;
    let live = true;
    fetch(`/api/series?ticker=${ticker}&range=${range}`)
      .then((r) => r.json())
      .then((b) => {
        if (live && Array.isArray(b.points)) setCache((c) => ({ ...c, [key]: b.points }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, ticker, range, cache]);

  const data = (points ?? []).map(([t, p]) => ({ t, p }));
  const first = data[0]?.p;
  const last = data.at(-1)?.p;
  const up = first != null && last != null ? last >= first : true;
  const color = up ? "var(--sol-green)" : "var(--down)";
  const change = first && last ? (last / first - 1) * 100 : null;
  const estClose = estCloses[ticker] ?? null;
  const locale = LOCALE[isLang(lang) ? lang : "en"];
  const fmtTime = (t: number) =>
    new Intl.DateTimeFormat(locale, range === "1d" ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric" }).format(t);

  return (
    <div className="beam rounded-xl border border-line bg-panel/85 p-5 shadow-[0_0_60px_-20px_rgba(153,69,255,0.45)] backdrop-blur" style={{ ["--beam-color" as string]: color }}>
      <p className="num flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-purple-light">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
        {copy.kicker}
      </p>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={`flex flex-wrap gap-1 ${props.single ? "hidden" : ""}`}>
            {tickers.map((tk) => (
              <button
                key={tk}
                type="button"
                onClick={() => setTicker(tk)}
                className={`num rounded px-2 py-0.5 text-xs transition-colors duration-150 ${tk === ticker ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}
              >
                {tk}
              </button>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-2">
            <span className="num grid h-8 w-8 place-items-center rounded-full border border-line bg-ink text-[10px] font-medium" aria-hidden>{ticker.slice(0, 2)}</span>
            <span className="leading-tight">
              <span className="num block font-medium">{ticker}</span>
              <span className="block text-xs text-mute">{names[ticker] ?? ""}</span>
            </span>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span className="num text-3xl font-medium">{last != null ? <NumberFlow value={last} format={{ style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> : "—"}</span>
            {last != null && estClose != null && (
              <span className={`num rounded px-1.5 py-0.5 text-xs ${last >= estClose ? "bg-sol-green/15 text-sol-green" : "bg-down/15 text-down"}`}>
                {(last >= estClose ? "▲ +" : "▼ ") + ((last / estClose - 1) * 100).toFixed(2)}% {copy.vsEstClose}
              </span>
            )}
          </p>
          <p className={`num text-sm ${change == null ? "text-mute" : change >= 0 ? "text-sol-green" : "text-down"}`}>
            {change != null ? (change >= 0 ? "▲ +" : "▼ ") + change.toFixed(2) + "% · " + copy.ranges[range] : points && points.length < 2 ? copy.unavailable : copy.loading}
          </p>
        </div>
        <div className="flex rounded-md border border-line p-0.5 text-xs">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`num rounded px-2.5 py-1 uppercase transition-colors duration-150 ${r === range ? "bg-paper text-ink" : "text-mute hover:text-paper"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      <div className="glow-line mt-4 h-56 sm:h-64" style={{ ["--line-glow" as string]: color }}>
        {data.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={color} stopOpacity={0.28} />
                  <stop offset="1" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={fmtTime} tick={{ fill: "var(--mute)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40} />
              <YAxis domain={["auto", "auto"]} orientation="right" tick={{ fill: "var(--mute)", fontSize: 11 }} axisLine={false} tickLine={false} width={52} tickFormatter={(v: number) => "$" + v.toFixed(0)} />
              <Tooltip
                contentStyle={{ background: "var(--ink)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }}
                labelFormatter={(t) => fmtTime(Number(t))}
                formatter={(v) => ["$" + Number(v).toFixed(2), ticker]}
              />
              {estClose != null && (
                <ReferenceLine
                  y={estClose}
                  stroke="var(--sol-blue)"
                  strokeDasharray="4 4"
                  label={{ value: copy.estClose + " $" + estClose.toFixed(2), fill: "var(--sol-blue)", fontSize: 11, position: "insideTopLeft" }}
                />
              )}
              <Area type="monotone" dataKey="p" stroke={color} strokeWidth={2} fill={`url(#${gid})`} animationDuration={900} />
              {data.length > 0 && (
                <ReferenceDot
                  x={data[data.length - 1].t}
                  y={data[data.length - 1].p}
                  r={4}
                  shape={(props: { cx?: number; cy?: number }) => (
                    <g>
                      <circle cx={props.cx} cy={props.cy} r={9} fill={color} opacity={0.25} className="live-dot" />
                      <circle cx={props.cx} cy={props.cy} r={3.5} fill={color} />
                    </g>
                  )}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="skeleton h-full" />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-mute">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-5 border-t border-dashed border-sol-blue" aria-hidden />
          {copy.estClose}
        </span>
        <span>{copy.nextOpen}: {props.nextOpen}</span>
      </div>
      <Link href={`/${lang}/s/${ticker}`} className={`btn-shine mt-4 inline-block ${props.single ? "!hidden" : ""} rounded-md bg-sol-purple px-4 py-2 text-sm font-medium text-white hover:bg-sol-purple/85`}>
        {copy.check.replace("{t}", ticker)}
      </Link>
    </div>
  );
}
