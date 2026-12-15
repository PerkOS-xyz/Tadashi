"use client";
import { AnimatePresence, motion } from "motion/react";
import { usePendingAmount } from "@/lib/amount-pending";
import { isLang, LOCALE } from "@/lib/i18n";

/** Keeps the last answer visible while the next amount loads: dimmed, with a note saying what is being asked. */
export function PendingDim({ children, label, lang }: { children: React.ReactNode; label: string; lang: string }) {
  const pending = usePendingAmount();
  return (
    <div className="relative" aria-busy={pending != null}>
      <div className={`transition-opacity duration-200 ${pending != null ? "pointer-events-none opacity-40" : "opacity-100"}`}>{children}</div>
      <AnimatePresence>
        {pending != null && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
            className="absolute left-0 top-6 z-10 flex items-center gap-3 rounded-full border border-sol-purple/50 bg-ink/90 px-4 py-2 text-sm text-paper shadow-lg backdrop-blur">
            <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-sol-purple/80 border-t-transparent motion-reduce:animate-none" />
            {label.replace("{amount}", "$" + pending.toLocaleString(LOCALE[isLang(lang) ? lang : "en"]))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
