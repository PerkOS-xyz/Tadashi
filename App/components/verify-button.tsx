"use client";
import { useState } from "react";

interface Labels { verify: string; ok: string; bad: string; chainOk: string; chainBad: string }

/**
 * Two checks in the browser: the SHA-256 of the text shown matches the receipt's fingerprint, and the same
 * fingerprint is in the Memo transaction on Solana (read straight from a public RPC, not from Tadashi).
 */
export function VerifyButton({ text, root, anchor, labels }: { text: string; root: string; anchor: { network: string; signature: string } | null; labels: Labels }) {
  const [hash, setHash] = useState<"ok" | "bad" | null>(null);
  const [chain, setChain] = useState<"ok" | "bad" | null>(null);
  const run = async () => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setHash(hex === root ? "ok" : "bad");
    if (!anchor) return;
    try {
      const rpc = anchor.network === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com";
      const res = await fetch(rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [anchor.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }] }),
      });
      const tx = (await res.json())?.result;
      const memos: string[] = (tx?.transaction?.message?.instructions ?? []).filter((i: { program?: string }) => i.program === "spl-memo").map((i: { parsed?: string }) => String(i.parsed));
      setChain(memos.some((m) => m === `tadashi:${hex}`) ? "ok" : "bad");
    } catch {
      setChain("bad");
    }
  };
  return (
    <span className="flex flex-col gap-1">
      <span className="inline-flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} className="rounded-md border border-sol-magenta/60 px-3 py-1.5 text-sm hover:bg-sol-magenta/10">{labels.verify}</button>
        {hash === "ok" && <span className="text-sm text-sol-green">{labels.ok}</span>}
        {hash === "bad" && <span className="text-sm text-paper">{labels.bad}</span>}
      </span>
      {chain === "ok" && <span className="text-sm text-sol-green">{labels.chainOk}</span>}
      {chain === "bad" && <span className="text-sm text-paper">{labels.chainBad}</span>}
    </span>
  );
}
