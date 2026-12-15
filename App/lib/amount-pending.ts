"use client";
// While a new amount loads, the page keeps the last answer on screen (dimmed) instead of wiping it.
import { useSyncExternalStore } from "react";

let pending: number | null = null;
const listeners = new Set<() => void>();
export const setPendingAmount = (a: number | null) => { pending = a; listeners.forEach((l) => l()); };
export const usePendingAmount = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => pending, () => null);
