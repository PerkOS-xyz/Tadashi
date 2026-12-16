"use client";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { track } from "@/components/track";
import { browserEars, browserVoice, elevenEars, elevenVoice, unlockAudio, type Ears, type Voice } from "@/lib/aun/voice";
import { dict, LOCALE, type Lang } from "@/lib/i18n";
import { signInMessage } from "@/lib/aun/sign-in-message";
import { useWallet } from "@/lib/wallet-store";

type Line = { who: "you" | "aun"; text: string };
type State = "idle" | "listening" | "thinking" | "speaking";

/**
 * Aun, Tadashi's guardian, as a voice: tap the mic, ask, and Aun answers out loud from the same reads the pages show.
 * It knows the page you're on (the stock and amount) and your wallet. Only for a connected wallet that signed in once
 * (a message, 7 days): the button always shows, and opening it asks to connect or sign first. It never buys, sells or signs.
 */
export function Aun({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const router = useRouter();
  const path = usePathname() ?? "";
  const search = useSearchParams();
  const wallet = useWallet();
  // ElevenLabs when the server has it on, the browser's own speech otherwise (and as fallback inside ElevenLabs's).
  const [provider, setProvider] = useState<"browser" | "elevenlabs">("browser");
  const ears: Ears = useMemo(() => (provider === "elevenlabs" ? elevenEars(browserEars()) : browserEars()), [provider]);
  const voice: Voice = useMemo(() => (provider === "elevenlabs" ? elevenVoice(browserVoice()) : browserVoice()), [provider]);
  useEffect(() => {
    let live = true;
    fetch("/api/aun/config").then((r) => r.json()).then((c) => { if (live && c?.voice === "elevenlabs") setProvider("elevenlabs"); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>("idle");
  const [heard, setHeard] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [mouth, setMouth] = useState(false);
  // The wallet signed in to Aun in this browser: undefined while checking, null if none.
  const [session, setSession] = useState<string | null | undefined>(undefined);
  const [signing, setSigning] = useState(false);
  const [signFailed, setSignFailed] = useState(false);
  const stop = useRef<() => void>(() => {});
  const end = useRef<HTMLDivElement>(null);

  // The page gives the context: /xx/s/TSLA?amount=50 → Tesla at $50.
  const ticker = /^\/[a-z]{2}\/s\/([A-Za-z]+)/.exec(path)?.[1]?.toUpperCase() ?? null;
  const amount = Number(search?.get("amount")) || null;

  // The mouth moves while Aun speaks: the "A" and the "Un" of the guardian pair.
  useEffect(() => {
    if (state !== "speaking") return;
    const id = setInterval(() => setMouth((m) => !m), 170);
    return () => { clearInterval(id); setMouth(false); };
  }, [state]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [lines, heard]);
  useEffect(() => () => stop.current(), []);
  useEffect(() => {
    if (!open || session !== undefined) return;
    let live = true;
    fetch("/api/aun/session").then((r) => r.json()).then((d) => { if (live) setSession(d?.wallet ?? null); }).catch(() => { if (live) setSession(null); });
    return () => { live = false; };
  }, [open, session]);
  // Disconnecting the wallet signs out of Aun too.
  useEffect(() => {
    if (wallet.ready && !wallet.address && session) {
      void fetch("/api/aun/session", { method: "DELETE" }).catch(() => {}).finally(() => setSession(null));
    }
  }, [wallet.ready, wallet.address, session]);
  const gate: "connect" | "sign" | null = !wallet.address ? "connect" : session === undefined ? null : session !== wallet.address ? "sign" : null;
  // Aun says hello first; the greeting isn't part of the conversation sent to the brain.
  const shown: Line[] = lines.length ? lines : [{ who: "aun", text: t.aunHello }];

  const signIn = async () => {
    const address = wallet.address;
    if (!address) return;
    setSigning(true); setSignFailed(false);
    try {
      const message = signInMessage(address, new Date().toISOString());
      const signature = await wallet.signMessage(message);
      const r = await fetch("/api/aun/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, message, signature }) });
      if (!r.ok) throw new Error(String(r.status));
      setSession(address);
      track("aun_signed_in");
    } catch {
      setSignFailed(true);
    } finally {
      setSigning(false);
    }
  };

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q) return;
    setLines((l) => [...l, { who: "you", text: q }]);
    setHeard(""); setState("thinking");
    const history = lines.filter((l) => l.text !== t.aunHello).slice(-6);
    const res = await fetch("/api/aun", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: q, lang, ticker, amount, history }) }).catch(() => null);
    if (res?.status === 401) { setSession(null); setState("idle"); return; } // the sign-in ended: the panel asks again
    const r = res?.ok ? await res.json().catch(() => null) : null;
    const reply: string = res?.status === 429 ? t.aunLimit : (r?.text ?? t.verifyUnread);
    setLines((l) => [...l, { who: "aun", text: reply }]);
    track("aun_asked");
    if (r?.go && r.go.split("#")[0] !== `${path}${search?.toString() ? `?${search}` : ""}`) router.push(r.go);
    else if (r?.go?.includes("#")) document.getElementById(r.go.split("#")[1])?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (voice.supported) {
      stop.current = voice.speak(reply, LOCALE[lang], () => setState("speaking"), () => setState("idle"));
    } else setState("idle");
  };

  const listen = () => {
    unlockAudio();
    stop.current();
    if (state === "listening") { setState("idle"); return; }
    setHeard(""); setState("listening");
    let last = "";
    let done = false;
    stop.current = ears.listen(LOCALE[lang], (text, final) => {
      last = text; setHeard(text);
      if (final && !done) { done = true; void ask(text); }
    }, () => {
      if (!done) { done = true; if (last) void ask(last); else setState("idle"); }
    });
  };

  const live = state === "listening" || state === "speaking";
  const face = state === "speaking" && mouth ? "/aun/aun-a.jpg" : "/aun/aun-un.jpg";

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)}
        aria-expanded={open} aria-label={t.aunOpen}
        className="fixed bottom-24 right-4 z-50 flex items-center gap-2 rounded-full border border-sol-green/40 bg-ink/90 py-1.5 pl-1.5 pr-4 shadow-[0_0_24px_-6px_rgba(20,241,149,0.6)] backdrop-blur-xl transition-transform hover:scale-105 lg:bottom-6">
        <Image src="/aun/aun-un.jpg" alt="" width={36} height={36} className="rounded-full" />
        <span className="text-sm font-medium text-paper">{t.aunOpen}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.22 }}
            role="dialog" aria-label="Aun"
            className="fixed inset-x-3 bottom-40 z-50 mx-auto flex max-h-[70vh] max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-ink/95 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-4 sm:w-[26rem] lg:bottom-20">
            <div className="relative flex items-center gap-3 border-b border-line p-3">
              <div className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-2 transition-shadow ${live ? "ring-sol-green shadow-[0_0_28px_-4px_rgba(20,241,149,0.7)]" : "ring-line"}`}>
                <Image src={face} alt="Aun" fill sizes="64px" className="object-cover" priority />
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-xs font-medium tracking-widest text-paper">
                  AUN <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${live ? "animate-pulse bg-sol-green" : "bg-mute"}`} /> {live ? "LIVE" : ""}
                </p>
                <p className="mt-0.5 text-xs text-mute">{state === "listening" ? t.aunListening : state === "thinking" ? t.aunThinking : t.aunRole}</p>
                <Wave active={live} />
              </div>
              <button type="button" onClick={() => { stop.current(); setState("idle"); setOpen(false); }} aria-label={t.aunClose} className="self-start rounded px-2 text-mute hover:text-paper">×</button>
            </div>

            {gate ? (
              <div className="space-y-3 p-4 text-sm">
                <p className="text-paper">{gate === "connect" ? t.aunGateConnect : t.aunGateSign}</p>
                {gate === "connect" ? (
                  <button type="button" onClick={() => wallet.connect()} disabled={!wallet.ready}
                    className="w-full rounded-md bg-sol-purple px-3 py-2.5 font-medium text-white hover:opacity-90 disabled:opacity-50">{t.connect}</button>
                ) : (
                  <button type="button" onClick={() => void signIn()} disabled={signing}
                    className="w-full rounded-md bg-sol-purple px-3 py-2.5 font-medium text-white hover:opacity-90 disabled:opacity-50">{signing ? "…" : t.aunGateSignBtn}</button>
                )}
                {signFailed && <p className="text-xs text-amber-300">{t.aunGateFailed}</p>}
              </div>
            ) : (<>
            <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm" aria-live="polite">
              {shown.map((l, i) => (
                <p key={i} className={l.who === "you" ? "ml-8 rounded-lg bg-sol-purple/15 px-3 py-2 text-paper" : "mr-4 rounded-lg border border-line px-3 py-2"}>
                  <span className="mb-0.5 block text-[10px] uppercase tracking-wider text-mute">{l.who === "you" ? t.aunYou : "Aun"}</span>{l.text}
                </p>
              ))}
              {heard && <p className="ml-8 rounded-lg border border-dashed border-sol-purple/40 px-3 py-2 text-mute">{heard}…</p>}
              <div ref={end} />
            </div>

            <form onSubmit={(e) => { e.preventDefault(); unlockAudio(); const q = draft; setDraft(""); void ask(q); }} className="flex items-center gap-2 border-t border-line p-3">
              {ears.supported && (
                <button type="button" onClick={listen} aria-pressed={state === "listening"} aria-label={t.aunMic}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg transition-colors ${state === "listening" ? "bg-sol-green text-ink" : "bg-sol-purple text-white hover:opacity-90"}`}>
                  {state === "listening" ? "■" : "🎙"}
                </button>
              )}
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={ears.supported ? t.aunPlaceholder : t.aunNoMic}
                className="min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:text-mute focus:border-sol-purple/60" />
              <button type="submit" disabled={!draft.trim() || state === "thinking"} className="rounded-md border border-line px-3 py-2 text-sm text-paper hover:border-mute disabled:opacity-50">→</button>
            </form>
            </>)}
            <p className="px-3 pb-3 text-[11px] text-mute">{t.aunNever}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** A voice wave: bars that move while Aun listens or speaks, still otherwise. */
function Wave({ active }: { active: boolean }) {
  return (
    <span aria-hidden className="mt-1.5 flex h-4 items-end gap-[3px]">
      {Array.from({ length: 18 }).map((_, i) => (
        <span key={i} className={`w-[3px] rounded-full ${active ? "aun-wave bg-sol-green" : "bg-line"}`} style={{ height: active ? undefined : 3, animationDelay: `${(i % 6) * 90}ms` }} />
      ))}
    </span>
  );
}
