"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

interface Flow { trades: Trade[]; source: "CoinGecko" | "GeckoTerminal" }
interface Trade { id: string; symbol: string; ticker: string; side: "buy" | "sell"; usd: number; at: string }

function ago(iso: string, now: number, lang: string) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return lang === "es" ? `hace ${s} s` : lang === "pt" ? `há ${s} s` : lang === "ja" ? `${s}秒前` : `${s}s ago`;
  const m = Math.round(s / 60);
  return lang === "es" ? `hace ${m} min` : lang === "pt" ? `há ${m} min` : lang === "ja" ? `${m}分前` : `${m}m ago`;
}

/**
 * Order flow: the latest real trades of stock tokens on Solana DEXs, asked for every minute. From CoinGecko they are
 * live; the kept ones (GeckoTerminal) can be half an hour old, so they are called recent. Each links to its transaction.
 */
export function OrderFlow({ lang, initial, labels }: { lang: string; initial: Flow; labels: { live: string; recent: string; source: string; buy: string; sell: string } }) {
  const [trades, setTrades] = useState(initial.trades.slice(0, 8));
  const [source, setSource] = useState(initial.source);
  // The clock starts in the browser only, so server and client render the same first frame.
  const [now, setNow] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const load = async () => {
      const res = await fetch("/api/flow").catch(() => null);
      const body = res?.ok ? await res.json() : null;
      if (Array.isArray(body?.trades) && body.trades.length) {
        setTrades(body.trades.slice(0, 8));
        setSource(body.source);
      }
      setNow(Date.now());
    };
    // Every minute, and only while the page is in front: a tab left open in the background costs no API calls.
    const a = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    const first = setTimeout(() => setNow(Date.now()), 0);
    const b = setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      clearInterval(a);
      clearInterval(b);
      clearTimeout(first);
    };
  }, []);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-panel/70 backdrop-blur sm:flex-row sm:items-stretch">
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3 sm:border-b-0 sm:border-r">
        <span className="relative flex h-2.5 w-2.5" aria-hidden>
          {source === "CoinGecko" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sol-green opacity-60" />}
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sol-green" />
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-medium">{source === "CoinGecko" ? labels.live : labels.recent}</span>
          <span className="num block text-[10px] uppercase tracking-[0.16em] text-mute">{labels.source} · {source}</span>
        </span>
      </div>
      <ul className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden px-2 py-2 sm:py-0">
        <AnimatePresence initial={false} mode="popLayout">
          {trades.map((t) => (
            <motion.li
              key={t.id}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, x: -24, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={reduce ? undefined : { opacity: 0, x: 24 }}
              transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
              className="shrink-0"
            >
              <a
                href={`https://solscan.io/tx/${t.id.split(":")[0]}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-md border border-line/70 px-2.5 py-1.5 text-xs hover:border-mute"
              >
                <span className={`num rounded px-1 text-[10px] font-medium ${t.side === "buy" ? "bg-sol-green/15 text-sol-green" : "bg-down/15 text-down"}`}>
                  {t.side === "buy" ? labels.buy : labels.sell}
                </span>
                <span className="num font-medium">{t.symbol}</span>
                <span className="num text-paper">${t.usd >= 1000 ? (t.usd / 1000).toFixed(1) + "K" : t.usd.toFixed(0)}</span>
                <span className="num text-[10px] text-mute">{now != null ? ago(t.at, now, lang) : ""}</span>
              </a>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
