"use client";
// A person adopts an AI agent: the link brings the agent's secret in the fragment (never sent to a server log), the
// person types the code the agent shows, sees which agent it is, and signs a message with their wallet.
import { useState, useSyncExternalStore } from "react";
import { track } from "@/components/track";
import { claimMessage } from "@/lib/agents/claim-message";
import { useWallet, walletEnabled } from "@/lib/wallet-store";

export interface ClaimCopy {
  noLink: string; code: string; look: string; looking: string; agent: string; what: string; notAccess: string;
  connect: string; sign: string; signing: string; done: string; doneNext: string;
  wrongCode: string; expired: string; claimed: string; keyExists: string; failed: string;
}
type Agent = { registration_id: string; label: string; user_code: string };
type Problem = "wrongCode" | "expired" | "claimed" | "keyExists" | "failed" | null;
const PROBLEM: Record<string, Problem> = { "wrong-code": "wrongCode", expired: "expired", claimed: "claimed", "key-exists": "keyExists" };

// The secret is taken out of the address bar as soon as it is read, so it doesn't stay in the history or a screenshot.
let secret = "";
function readSecret() {
  const inUrl = /^#([\w-]{43})$/.exec(window.location.hash)?.[1];
  if (inUrl) {
    secret = inUrl;
    window.history.replaceState(null, "", window.location.pathname);
  }
  return secret;
}
const onHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

export function ClaimAgent({ copy: t }: { copy: ClaimCopy }) {
  const token = useSyncExternalStore<string | null>(onHash, readSecret, () => null);
  const wallet = useWallet();
  const [code, setCode] = useState("");
  const [agent, setAgent] = useState<Agent | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  const post = async (path: string, body: object) => {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json().catch(() => null);
    if (!r.ok) throw PROBLEM[String(b?.error)] ?? "failed";
    return b;
  };
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setProblem(null);
    try { await f(); } catch (e) { setProblem(typeof e === "string" ? (e as Problem) : "failed"); } finally { setBusy(false); }
  };
  const look = () => run(async () => setAgent(await post("/api/agent/identity/claim", { claim_token: token, user_code: code })));
  const adopt = () => run(async () => {
    if (!agent || !wallet.address) return;
    const address = wallet.address;
    const message = claimMessage({ label: agent.label, id: agent.registration_id, code: agent.user_code, address, isoTime: new Date().toISOString() });
    const signature = await wallet.signMessage(message);
    await post("/api/agent/identity/claim/complete", { claim_token: token, user_code: agent.user_code, address, message, signature });
    setDone(true);
    track("agent_adopted");
  });

  if (token === null || !walletEnabled) return null;
  const main = "rounded-lg bg-sol-green px-5 py-2.5 text-sm font-medium text-ink hover:brightness-110 disabled:opacity-50";
  return (
    <div className="mt-8 max-w-xl rounded-xl border border-sol-green/40 bg-panel/60 p-5" aria-live="polite">
      {!token ? <p className="text-sm leading-relaxed text-mute">{t.noLink}</p> : done ? (
        <>
          <p className="font-medium text-sol-green">{t.done.replace("{agent}", agent?.label ?? "")}</p>
          <p className="mt-2 text-sm leading-relaxed text-mute">{t.doneNext}</p>
        </>
      ) : !agent ? (
        <form onSubmit={(e) => { e.preventDefault(); void look(); }}>
          <label htmlFor="agent-code" className="text-sm">{t.code}</label>
          <div className="mt-3 flex flex-wrap gap-2">
            <input id="agent-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-EFGH" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12}
              className="num w-44 rounded-lg border border-line bg-ink px-3 py-2.5 text-base uppercase tracking-widest outline-none placeholder:text-mute focus:border-sol-purple/60" />
            <button type="submit" className={main} disabled={busy || code.replace(/[^a-z]/gi, "").length < 8}>{busy ? t.looking : t.look}</button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-sm text-mute">{t.agent}</p>
          <p className="mt-1 font-display text-2xl font-bold">{agent.label}</p>
          <p className="num mt-1 text-xs text-mute">{agent.registration_id} · {agent.user_code}</p>
          <p className="mt-4 text-sm leading-relaxed text-paper/90">{t.what}</p>
          <p className="mt-2 text-sm leading-relaxed text-mute">{t.notAccess}</p>
          <div className="mt-5">
            {!wallet.address
              ? <button type="button" className={main} disabled={!wallet.ready} onClick={wallet.connect}>{t.connect}</button>
              : <button type="button" className={main} disabled={busy} onClick={() => void adopt()}>{busy ? t.signing : t.sign}</button>}
          </div>
        </>
      )}
      {problem && <p className="mt-4 text-sm text-amber-300">{t[problem]}</p>}
    </div>
  );
}
