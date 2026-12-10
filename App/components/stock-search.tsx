"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export interface SearchItem { ticker: string; name: string }

export function StockSearch({ lang, items, placeholder, emptyText }: { lang: string; items: SearchItem[]; placeholder: string; emptyText: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return items.filter((i) => i.ticker.toLowerCase().startsWith(s) || i.name.toLowerCase().includes(s));
  }, [q, items]);
  const go = (ticker: string) => router.push(`/${lang}/s/${ticker}`);

  return (
    <div className="relative">
      <form onSubmit={(e) => { e.preventDefault(); if (matches[0]) go(matches[0].ticker); }}>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full rounded-lg border border-line bg-panel px-4 py-3.5 text-base text-paper placeholder:text-mute focus:border-sol-purple focus:outline-none"
        />
      </form>
      {q.trim() && (
        <ul className="absolute z-10 mt-2 w-full overflow-hidden rounded-lg border border-line bg-panel shadow-xl">
          {matches.length ? (
            matches.map((m) => (
              <li key={m.ticker}>
                <button type="button" onClick={() => go(m.ticker)} className="flex w-full items-baseline gap-3 px-4 py-3 text-left hover:bg-line">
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
