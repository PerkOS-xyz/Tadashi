"use client";
import { useEffect, useState } from "react";

/** A small ring that fills up until the next real refresh; `at` is when the last data arrived. */
export function RefreshRing({ at, every, label }: { at: number | null; every: number; label: (secs: number | null) => string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const p = at != null && now != null ? Math.min(1, (now - at) / every) : 0;
  const secs = at != null && now != null ? Math.max(0, Math.round((now - at) / 1000)) : null;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-mute">
      <span className="refresh-ring relative grid h-4 w-4 place-items-center" style={{ ["--p" as string]: p }} aria-hidden>
        <span className="h-2.5 w-2.5 rounded-full bg-ink" />
      </span>
      <span className="num">{label(secs)}</span>
    </span>
  );
}
