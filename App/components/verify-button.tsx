"use client";
import { useEffect, useState } from "react";
import { findAnchor, findAnchorViaServer, type AnchorResult } from "@/lib/anchor-verify";

interface Labels { verify: string; ok: string; bad: string; chainOk: string; chainOkServer: string; chainBad: string; chainUnknown: string; chainBusy: string; viewTx: string }

/**
 * Two checks in the browser: the SHA-256 of the text shown matches the receipt's fingerprint, and the same
 * fingerprint is in the Memo transaction on Solana. Solana is read straight from public nodes, not from Tadashi;
 * if none answers this browser, Tadashi's server reads it and the button says so. If nothing answers at all,
 * it says "not checked" instead of saying the fingerprint isn't there.
 */
export function VerifyButton({ text, root, anchor, labels }: { text: string; root: string; anchor: { network: string; signature: string; url?: string } | null; labels: Labels }) {
  const [hash, setHash] = useState<"ok" | "bad" | null>(null);
  const [chain, setChain] = useState<AnchorResult | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setChain(null);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setHash(hex === root ? "ok" : "bad");
    if (anchor) {
      let found = await findAnchor(anchor.signature, anchor.network, hex);
      if (found.state === "unreachable") found = await findAnchorViaServer(anchor.signature, anchor.network, hex);
      setChain(found);
    }
    setBusy(false);
  };
  // The check runs by itself when the receipt opens, right after the seal lands; the button repeats it.
  useEffect(() => {
    const id = setTimeout(run, 800);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);
  const host = chain?.node ? new URL(chain.node).host : null;
  const txLink = anchor?.url ? <> <a className="text-sol-blue hover:underline" href={anchor.url} target="_blank" rel="noreferrer">{labels.viewTx} ↗</a></> : null;
  return (
    <span className="flex flex-col gap-1">
      <span className="inline-flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={busy} className="rounded-md border border-sol-magenta/60 px-3 py-1.5 text-sm hover:bg-sol-magenta/10 disabled:opacity-60">{labels.verify}</button>
        {hash === "ok" && <span className="rise text-sm text-sol-green" role="status">{labels.ok}</span>}
        {hash === "bad" && <span className="text-sm text-paper">{labels.bad}</span>}
      </span>
      {busy && anchor && hash && <span className="text-sm text-mute" aria-live="polite">{labels.chainBusy}</span>}
      {chain?.state === "found" && chain.via === "browser" && <span className="text-sm text-sol-green">{labels.chainOk}{host && <span className="num text-xs text-mute"> ({host})</span>}</span>}
      {chain?.state === "found" && chain.via === "server" && <span className="text-sm text-sol-green">{labels.chainOkServer}{txLink}</span>}
      {(chain?.state === "mismatch" || chain?.state === "missing") && <span className="text-sm text-paper">{labels.chainBad}{txLink}</span>}
      {chain?.state === "unreachable" && <span className="text-sm text-mute">{labels.chainUnknown}{txLink}</span>}
    </span>
  );
}
