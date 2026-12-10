"use client";
import { useState } from "react";

/** Recomputes the SHA-256 of the hashed text in the browser and compares it with the stored root. */
export function VerifyButton({ text, root, labels }: { text: string; root: string; labels: { verify: string; ok: string; bad: string } }) {
  const [result, setResult] = useState<"ok" | "bad" | null>(null);
  const run = async () => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setResult(hex === root ? "ok" : "bad");
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button type="button" onClick={run} className="rounded-md border border-sol-magenta/60 px-3 py-1.5 text-sm hover:bg-sol-magenta/10">{labels.verify}</button>
      {result === "ok" && <span className="text-sm text-sol-green">{labels.ok}</span>}
      {result === "bad" && <span className="text-sm text-paper">{labels.bad}</span>}
    </span>
  );
}
