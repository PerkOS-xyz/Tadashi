"use client";
import { useSyncExternalStore } from "react";

/**
 * Simple by default; Expert shows the chart, Tadashi's data checks and the three-amount table. The choice is the same
 * one the dashboard keeps (localStorage "tadashi-view"), so a person picks it once.
 */
const KEY = "tadashi-view";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => { listeners.delete(l); window.removeEventListener("storage", l); };
};
const read = () => { try { return localStorage.getItem(KEY) === "expert"; } catch { return false; } };
export const useExpert = () => useSyncExternalStore(subscribe, read, () => false);
const setExpert = (on: boolean) => {
  try { localStorage.setItem(KEY, on ? "expert" : "basic"); } catch { /* private mode */ }
  listeners.forEach((l) => l());
};

export function ExpertOnly({ children, force = false }: { children: React.ReactNode; force?: boolean }) {
  return useExpert() || force ? <>{children}</> : null;
}

export function ViewToggle({ more, less }: { more: string; less: string }) {
  const expert = useExpert();
  return (
    <p className="mt-8">
      <button type="button" onClick={() => setExpert(!expert)} className="rounded-md border border-line px-3 py-1.5 text-sm text-paper transition-colors hover:border-sol-purple/60 hover:bg-sol-purple/10">
        {expert ? less : more}
      </button>
    </p>
  );
}
