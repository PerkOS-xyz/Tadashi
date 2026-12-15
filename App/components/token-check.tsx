"use client";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { dict, type Lang } from "@/lib/i18n";
import type { TokenCheck as Result } from "@/lib/token-check";

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** "Is this the token you think it is?": paste a contract, see whether it is one Tadashi reads, and the real ones if not. */
export function TokenCheck({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [n, setN] = useState(0);
  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = draft.trim();
    if (!SOLANA_ADDRESS.test(a)) { setBad(true); setRes(null); return; }
    setBad(false); setBusy(true);
    const r = await fetch(`/api/token-check?mint=${a}`).then((x) => (x.ok ? x.json() : { state: "unread" })).catch(() => ({ state: "unread" }));
    setRes(r as Result); setN((x) => x + 1); setBusy(false);
  };
  const label = (r: { name: string | null; symbol: string | null }) => (r.symbol || r.name ? `"${r.symbol ?? r.name}"` : t.verifyThisToken);
  return (
    <section id="verify" className="mt-8 scroll-mt-24 rounded-2xl border border-line bg-panel/60 p-5">
      <h2 className="font-display text-xl font-bold">{t.verifyTitle}</h2>
      <p className="mt-1 max-w-2xl text-sm text-mute">{t.verifyBody}</p>
      <form onSubmit={check} className="mt-3 flex flex-wrap gap-2">
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setBad(false); }} placeholder={t.verifyPlaceholder} autoComplete="off" spellCheck={false}
          className="num min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:font-sans placeholder:text-mute focus:border-sol-purple/60" />
        <button type="submit" disabled={busy} className="rounded-md border border-line px-4 py-2 text-sm hover:border-mute disabled:opacity-60">{busy ? "…" : t.verifyGo}</button>
      </form>
      {bad && <p className="mt-2 text-sm text-amber-300" role="alert">{t.verifyBad}</p>}
      {res && (
          <motion.div key={`${n}-${res.state}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="mt-3 text-sm" role="status">
            {res.state === "covered" && (
              <p><span className="text-sol-green">✓</span> {t.verifyCovered(res.symbol, res.issuer, res.stock, res.tokens)} <Link href={`/${lang}/s/${res.ticker}`} className="text-sol-blue hover:underline">{t.verifyCheckStock(res.ticker)}</Link></p>
            )}
            {res.state === "lookalike" && (
              <>
                <p><span className="text-amber-300">!</span> {t.verifyLookalike(label(res), res.stock)}</p>
                <ul className="mt-2 space-y-1">
                  {res.official.map((o) => <li key={o.mint} className="text-xs"><span className="num text-paper">{o.symbol}</span> <span className="text-mute">· {o.issuer} · </span><span className="num break-all text-mute">{o.mint}</span></li>)}
                </ul>
                <Link href={`/${lang}/s/${res.ticker}`} className="mt-2 inline-block text-sol-blue hover:underline">{t.verifyCheckStock(res.ticker)}</Link>
              </>
            )}
            {res.state === "not-listed" && <p><span className="text-mute">?</span> {t.verifyNotListed(label(res))}</p>}
            {res.state === "not-a-token" && <p className="text-mute">{t.verifyNotToken}</p>}
            {res.state === "unread" && <p className="text-mute">{t.verifyUnread}</p>}
          </motion.div>
        )}
    </section>
  );
}
