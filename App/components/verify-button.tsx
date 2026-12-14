"use client";
import { useState } from "react";
import { findAnchor, type AnchorState } from "@/lib/anchor-verify";

interface Labels { verify: string; ok: string; bad: string; chainOk: string; chainBad: string; chainUnknown: string; viewTx: string }

/**
 * Two checks in the browser: the SHA-256 of the text shown matches the receipt's fingerprint, and the same
 * fingerprint is in the Memo transaction on Solana (read straight from a public node, not from Tadashi).
 * If no public node can be reached from this browser, it says so instead of saying the fingerprint isn't there.
 */
export function VerifyButton({ text, root, anchor, labels }: { text: string; root: string; anchor: { network: string; signature: string; url?: string } | null; labels: Labels }) {
  const [hash, setHash] = useState<"ok" | "bad" | null>(null);
  const [chain, setChain] = useState<{ state: AnchorState; node: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setChain(null);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setHash(hex === root ? "ok" : "bad");
    if (anchor) setChain(await findAnchor(anchor.signature, anchor.network, hex));
    setBusy(false);
  };
  const host = chain?.node ? new URL(chain.node).host : null;
  return (
    <span className="flex flex-col gap-1">
      <span className="inline-flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={busy} className="rounded-md border border-sol-magenta/60 px-3 py-1.5 text-sm hover:bg-sol-magenta/10 disabled:opacity-60">{labels.verify}</button>
        {hash === "ok" && <span className="text-sm text-sol-green">{labels.ok}</span>}
        {hash === "bad" && <span className="text-sm text-paper">{labels.bad}</span>}
      </span>
      {chain?.state === "found" && <span className="text-sm text-sol-green">{labels.chainOk}{host && <span className="num text-xs text-mute"> ({host})</span>}</span>}
      {(chain?.state === "mismatch" || chain?.state === "missing") && <span className="text-sm text-paper">{labels.chainBad}</span>}
      {chain?.state === "unreachable" && (
        <span className="text-sm text-mute">
          {labels.chainUnknown}
          {anchor?.url && <> <a className="text-sol-blue hover:underline" href={anchor.url} target="_blank" rel="noreferrer">{labels.viewTx} ↗</a></>}
        </span>
      )}
    </span>
  );
}
