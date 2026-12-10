"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { track } from "@/components/track";
import { dict, type Lang } from "@/lib/i18n";

/** Asks the server to recompute this check, hash it and store it; then opens the receipt. */
export function ReceiptButton({ lang, ticker, amount }: { lang: Lang; ticker: string; amount: number }) {
  const t = dict(lang);
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const save = async () => {
    setState("saving");
    const res = await fetch("/api/receipts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticker, amount }) }).catch(() => null);
    const body = res?.ok ? await res.json() : null;
    if (body?.id) { track("receipt_made"); router.push(`/${lang}/r/${body.id}`); }
    else setState("error");
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" onClick={save} disabled={state === "saving"} className="rounded-md border border-sol-magenta/60 px-3 py-1.5 text-sm text-paper hover:bg-sol-magenta/10 disabled:opacity-60">
        {state === "saving" ? t.savingReceipt : t.saveReceipt}
      </button>
      {state === "error" && <span className="text-sm text-mute">{t.receiptError}</span>}
    </span>
  );
}
