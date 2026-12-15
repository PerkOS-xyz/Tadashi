"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Sparkline } from "@/components/sparkline";

interface Row { ticker: string; name: string; price: number | null; change24hPct: number | null; spark: [number, number][] }

export interface PaletteLabels {
  open: string;
  placeholder: string;
  stocks: string;
  actions: string;
  dashboard: string;
  market: string;
  how: string;
  language: string;
  empty: string;
}

type Item = { kind: "stock"; row: Row } | { kind: "action"; id: "market" | "dashboard" | "how" | "language"; label: string };

/**
 * Cmd/Ctrl+K from anywhere: jump to any stock (live price and 24h line) or to an app section. Arrow keys move,
 * Enter opens, Esc closes.
 */
export function CommandPalette({ lang, labels }: { lang: string; labels: PaletteLabels }) {
  const router = useRouter();
  const path = usePathname() ?? `/${lang}`;
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const show = useCallback(() => {
    setOpen(true);
    setQ("");
    setActive(0);
    fetch("/api/market")
      .then((r) => r.json())
      .then((b) => {
        if (Array.isArray(b.rows)) setRows(b.rows);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, show]);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 10);
  }, [open]);

  const items: Item[] = useMemo(() => {
    const s = q.trim().toLowerCase();
    const stocks = rows
      .filter((r) => !s || r.ticker.toLowerCase().includes(s) || r.name.toLowerCase().includes(s))
      .map((row): Item => ({ kind: "stock", row }));
    const actions: Item[] = [
      { kind: "action", id: "market", label: labels.market },
      { kind: "action", id: "dashboard", label: labels.dashboard },
      { kind: "action", id: "how", label: labels.how },
      { kind: "action", id: "language", label: labels.language },
    ];
    return [...stocks, ...actions.filter((a) => a.kind === "action" && (!s || a.label.toLowerCase().includes(s)))];
  }, [rows, q, labels]);

  const choose = (it: Item | undefined) => {
    if (!it) return;
    setOpen(false);
    if (it.kind === "stock") router.push(`/${lang}/s/${it.row.ticker}`);
    else if (it.id === "market") router.push(`/${lang}`);
    else if (it.id === "dashboard") router.push(`/${lang}/app`);
    else if (it.id === "how") router.push(`/${lang}/how`);
    else {
      const other = lang === "en" ? "es" : "en";
      document.cookie = `lang=${other}; path=/; max-age=31536000; samesite=lax`;
      router.push(path.replace(/^\/(en|es|pt|ja)(?=\/|$)/, `/${other}`));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="hidden items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-xs text-mute transition-colors hover:border-mute hover:text-paper lg:inline-flex"
        aria-label={labels.open}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        {labels.open}
        <kbd className="num rounded border border-line px-1 text-[10px]">⌘K</kbd>
      </button>
      {/* Portal to <body>: the header's backdrop blur would otherwise trap a fixed overlay inside it. */}
      {typeof document !== "undefined" && createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/70 px-4 pt-[12vh] backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={labels.open}
              className="beam w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_30px_120px_-20px_rgba(153,69,255,0.55)]"
              initial={reduce ? false : { opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 520, damping: 38 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-mute" aria-hidden>
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={labels.placeholder}
                  className="h-14 flex-1 bg-transparent text-base text-paper placeholder:text-mute focus:outline-none focus-visible:outline-none"
                />
                <kbd className="num rounded border border-line px-1.5 text-[10px] text-mute">esc</kbd>
              </div>
              <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
                {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-mute">{labels.empty}</li>}
                {items.map((it, i) => {
                  const first = i === 0 || items[i - 1].kind !== it.kind;
                  const isActive = i === active;
                  return (
                    <li key={it.kind === "stock" ? it.row.ticker : it.id} role="option" aria-selected={isActive}>
                      {first && <p className="px-3 pb-1 pt-2 text-[10px] uppercase tracking-[0.16em] text-mute">{it.kind === "stock" ? labels.stocks : labels.actions}</p>}
                      <button
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={() => choose(it)}
                        className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${isActive ? "bg-sol-purple/15" : ""}`}
                      >
                        {isActive && <motion.span layoutId="palette-active" className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-sol-purple shadow-[0_0_10px_var(--sol-purple)]" aria-hidden />}
                        {it.kind === "stock" ? (
                          <>
                            <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-ink text-[10px]">{it.row.ticker.slice(0, 2)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="num block text-sm font-medium">{it.row.ticker}</span>
                              <span className="block truncate text-xs text-mute">{it.row.name}</span>
                            </span>
                            <Sparkline points={it.row.spark} width={80} height={24} />
                            <span className="w-24 text-right">
                              <span className="num block text-sm">{it.row.price != null ? "$" + it.row.price.toFixed(2) : "—"}</span>
                              <span className={`num block text-xs ${(it.row.change24hPct ?? 0) >= 0 ? "text-sol-green" : "text-down"}`}>
                                {it.row.change24hPct != null ? `${it.row.change24hPct >= 0 ? "+" : ""}${it.row.change24hPct.toFixed(2)}%` : ""}
                              </span>
                            </span>
                          </>
                        ) : (
                          <span className="flex-1 text-sm">{it.label}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}
