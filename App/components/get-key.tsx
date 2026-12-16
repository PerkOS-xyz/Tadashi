"use client";
// The free API key, on the API page: connect a wallet, sign a message, and the key is shown once. It lives only in this
// component's state: not stored in the browser, not sent to the counters.
import { useState } from "react";
import { track } from "@/components/track";
import { keyMessage } from "@/lib/api/key-message";
import { useWallet, walletEnabled } from "@/lib/wallet-store";

export interface GetKeyCopy {
  title: string; intro: string; connect: string; sign: string; signing: string;
  ready: string; saveNow: string; copy: string; copied: string; server: string;
  exists: string; replace: string; replaceConfirm: string; replaceYes: string; cancel: string;
  failed: string; limit: string; off: string;
}
type Result = { key: string; id: string; callsPerMonth: number; callsPerMinute: number };
type Problem = "failed" | "limit" | "off" | null;

export function GetKey({ copy: t }: { copy: GetKeyCopy }) {
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [taken, setTaken] = useState<{ wallet: string; id: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [copied, setCopied] = useState(false);
  if (!walletEnabled) return null;
  const { address } = wallet;
  const exists = taken && taken.wallet === address ? taken : null;

  const get = async (replace: boolean) => {
    if (!address || busy) return;
    setBusy(true); setProblem(null); setCopied(false);
    try {
      const message = keyMessage(address, new Date().toISOString(), replace);
      const signature = await wallet.signMessage(message);
      const r = await fetch("/api/v1/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, message, signature, replace }) });
      const b = await r.json().catch(() => null);
      if (r.ok && typeof b?.key === "string") {
        setResult(b as Result); setTaken(null); setAsking(false);
        track("api_key_taken");
      } else if (b?.error?.code === "key-exists") setTaken({ wallet: address, id: String(b.error.id ?? "") });
      else setProblem(b?.error?.code === "daily-limit" || b?.error?.code === "rate-limited" ? "limit" : b?.error?.code === "key-disabled" ? "off" : "failed");
    } catch {
      setProblem("failed");
    } finally {
      setBusy(false);
    }
  };

  const main = "rounded-lg bg-sol-green px-5 py-2.5 text-sm font-medium text-ink hover:brightness-110 disabled:opacity-50";
  const quiet = "rounded-lg border border-line px-4 py-2.5 text-sm text-paper hover:border-mute disabled:opacity-50";
  return (
    <div className="mt-6 rounded-xl border border-sol-green/40 bg-panel/60 p-5" aria-live="polite">
      <p className="font-medium">{t.title}</p>
      {result ? (
        <>
          <p className="mt-2 text-sm text-mute">{t.ready.replace("{month}", result.callsPerMonth.toLocaleString("en-US")).replace("{minute}", String(result.callsPerMinute))}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="num min-w-0 flex-1 break-all rounded-lg border border-line bg-ink/60 px-3 py-2.5 text-[12.5px]">{result.key}</code>
            <button type="button" className={main} onClick={() => { navigator.clipboard.writeText(result.key).then(() => setCopied(true), () => {}); }}>{copied ? t.copied : t.copy}</button>
          </div>
          <p className="mt-3 text-sm text-amber-300">{t.saveNow}</p>
          <p className="mt-1 text-sm text-mute">{t.server}</p>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-mute">{exists ? t.exists.replace("{id}", exists.id) : t.intro}</p>
          {exists && asking && <p className="mt-2 text-sm text-amber-300">{t.replaceConfirm}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!address ? (
              <button type="button" className={main} disabled={!wallet.ready} onClick={wallet.connect}>{t.connect}</button>
            ) : !exists ? (
              <button type="button" className={main} disabled={busy} onClick={() => void get(false)}>{busy ? t.signing : t.sign}</button>
            ) : !asking ? (
              <button type="button" className={quiet} onClick={() => setAsking(true)}>{t.replace}</button>
            ) : (
              <>
                <button type="button" className={main} disabled={busy} onClick={() => void get(true)}>{busy ? t.signing : t.replaceYes}</button>
                <button type="button" className={quiet} disabled={busy} onClick={() => setAsking(false)}>{t.cancel}</button>
              </>
            )}
          </div>
          {problem && <p className="mt-3 text-sm text-amber-300">{problem === "limit" ? t.limit : problem === "off" ? t.off : t.failed}</p>}
        </>
      )}
    </div>
  );
}
