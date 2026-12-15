"use client";
import { isLang, LOCALE } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { setPendingAmount } from "@/lib/amount-pending";
import { motion } from "motion/react";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/core/inputs";

/** $50 / $500 / $5,000 with a sliding highlight, plus any amount. */
export function AmountPicker({
  lang,
  ticker,
  amount,
  presets,
  labels,
}: {
  lang: string;
  ticker: string;
  amount: number;
  presets: readonly number[];
  labels: { amountLabel: string; amountCustom: string; amountGo: string };
}) {
  const custom = !presets.includes(amount);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // A new amount loads in a transition: the last answer stays on screen, dimmed, until the new one is ready.
  const go = (a: number) => {
    if (a === amount) return;
    setPendingAmount(a);
    startTransition(() => router.push(`/${lang}/s/${ticker}?amount=${a}`, { scroll: false }));
  };
  useEffect(() => { if (!isPending) setPendingAmount(null); }, [isPending, amount]);
  const fmt = (n: number) => "$" + n.toLocaleString(LOCALE[isLang(lang) ? lang : "en"]);
  return (
    <form action={`/${lang}/s/${ticker}`} className="mt-8 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        const n = Number(new FormData(e.currentTarget).get("amount"));
        if (!Number.isFinite(n) || n < MIN_AMOUNT || n > MAX_AMOUNT) return; // the server adjusts odd amounts
        e.preventDefault();
        go(Math.round(n));
      }}>
      <span className="mr-1 text-sm text-mute">{labels.amountLabel}</span>
      <span className="relative flex rounded-lg border border-line bg-panel/60 p-1">
        {presets.map((a) => (
          <Link
            key={a}
            href={`/${lang}/s/${ticker}?amount=${a}`}
            scroll={false}
            onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(a); }}
            aria-current={a === amount ? "true" : undefined}
            className={`num relative rounded-md px-3 py-1.5 text-sm transition-colors duration-150 ${a === amount ? "text-ink" : "text-paper hover:text-white"}`}
          >
            {a === amount && (
              <motion.span
                layoutId="amount-pill"
                className="absolute inset-0 rounded-md bg-paper shadow-[0_0_20px_-4px_rgba(185,140,255,0.7)]"
                transition={{ type: "spring", stiffness: 500, damping: 36 }}
                aria-hidden
              />
            )}
            <span className="relative">{fmt(a)}</span>
          </Link>
        ))}
      </span>
      <label className={`flex items-center gap-1 rounded-lg border px-2 focus-within:border-sol-purple ${custom ? "border-sol-purple/60 shadow-[0_0_18px_-6px_var(--sol-purple)]" : "border-line"}`}>
        <span className="num text-sm text-mute">$</span>
        <input
          name="amount"
          type="number"
          min={MIN_AMOUNT}
          max={MAX_AMOUNT}
          defaultValue={custom ? amount : undefined}
          placeholder={labels.amountCustom}
          aria-label={labels.amountCustom}
          className="num w-28 bg-transparent py-2 text-sm text-paper placeholder:font-sans placeholder:text-mute focus:outline-none"
        />
      </label>
      <button type="submit" className="rounded-lg border border-line px-3 py-2 text-sm text-mute hover:border-mute hover:text-paper">
        {labels.amountGo}
      </button>
    </form>
  );
}
