"use client";
// Counts the steps of a visit (lib/funnel.ts). Fire-and-forget; never blocks the page and never stores anything personal.
import { useEffect } from "react";
import { sourceOf, type FunnelEvent } from "@/lib/funnel";

const SRC_KEY = "tadashi-src";

/** The source of this tab's visit, fixed at its first page so later steps keep it (sessionStorage, not a cookie). */
function source(): string {
  try {
    const saved = sessionStorage.getItem(SRC_KEY);
    if (saved) return saved;
    const s = sourceOf(window.location.search, document.referrer);
    sessionStorage.setItem(SRC_KEY, s);
    return s;
  } catch {
    return sourceOf(window.location.search, document.referrer);
  }
}

/** Sends one step. With `once`, only the first time in this tab (a page view, a connected wallet). */
export function track(e: FunnelEvent, opts: { once?: string } = {}) {
  if (typeof window === "undefined") return;
  try {
    if (opts.once) {
      const k = `tadashi-ev:${e}:${opts.once}`;
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    }
  } catch { /* private mode: count anyway */ }
  const body = JSON.stringify({ e, src: source() });
  if (navigator.sendBeacon?.("/api/event", new Blob([body], { type: "application/json" }))) return;
  void fetch("/api/event", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
}

/** Drop into a page to count its view once per tab and path. */
export function TrackView({ event, id }: { event: FunnelEvent; id?: string }) {
  useEffect(() => {
    track(event, { once: id ?? window.location.pathname });
  }, [event, id]);
  return null;
}
