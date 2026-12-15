"use client";
// The followed stocks in localStorage, shared by the stock page's button and the dashboard.
import { useSyncExternalStore } from "react";
import { FOLLOW_KEY, parseFollowed } from "@/lib/follow";

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => { listeners.delete(l); window.removeEventListener("storage", l); };
};
const read = () => { try { return localStorage.getItem(FOLLOW_KEY); } catch { return null; } };

export function useFollowed(): string[] {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return parseFollowed(raw);
}

export function saveFollowed(list: string[]) {
  try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(list)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}
