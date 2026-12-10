"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export interface SearchItem { ticker: string; name: string }

/** Search by ticker or name. "/" focuses it from anywhere on the page; Enter or the arrow opens the first match. */
export function StockSearch({ lang, items, placeholder, emptyText }: { lang: string; items: SearchItem[]; placeholder: string; emptyText: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return items.filter((i) => i.ticker.toLowerCase().startsWith(s) || i.name.toLowerCase().includes(s));
  }, [q, items]);
  const go = (ticker: string) => router.push(`/${lang}/s/${ticker}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (matches[0]) go(matches[0].ticker);
        }}
        className="flex items-center gap-2 rounded-lg border border-line bg-panel py-1.5 pl-3 pr-1.5 focus-within:border-sol-purple"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-mute" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-paper placeholder:text-mute focus:outline-none"
        />
        <kbd className="num hidden rounded border border-line px-1.5 text-xs text-mute sm:inline">/</kbd>
        <button type="submit" aria-label="Go" className="grid h-9 w-9 place-items-center rounded-md bg-sol-purple text-white hover:bg-sol-purple/85">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
      {q.trim() && (
        <ul className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-line bg-panel shadow-xl">
          {matches.length ? (
            matches.map((m) => (
              <li key={m.ticker}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(m.ticker)}
                  className="flex w-full items-baseline gap-3 px-4 py-3 text-left hover:bg-line focus:bg-line"
                >
                  <span className="num font-medium">{m.ticker}</span>
                  <span className="text-sm text-mute">{m.name}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-4 py-3 text-sm text-mute">
              {emptyText} <span className="num text-paper">{items.map((i) => i.ticker).join(" · ")}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
