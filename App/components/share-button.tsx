"use client";
// Share a Tadashi page: X, the phone's own share sheet when there is one, or copy the link. Each use is counted (lib/funnel.ts).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@/components/track";

export interface ShareCopy { x: string; native: string; copy: string; copied: string; wa?: string; waCopied?: string; ig?: string; igSaved?: string }

/** `path` is the page to share, e.g. "/es/s/NVDA". The link carries ?s= so we know which shares bring visits. */
export function ShareButton({ path, text, waText, storyUrl, storyName = "tadashi.png", copy, className = "" }: { path: string; text: string; waText?: string; storyUrl?: string; storyName?: string; copy: ShareCopy; className?: string }) {
  // Only phones and tablets get the system share sheet: on desktop the X button and copy cover it.
  const canNative = useSyncExternalStore(noSubscribe, hasNativeShare, () => false);
  const [copied, setCopied] = useState(false);
  const [waCopied, setWaCopied] = useState(false);
  const link = (s: string) => `https://www.tadashi.app${path}${path.includes("?") ? "&" : "?"}s=${s}`;
  const xHref = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link("x"))}`;

  const native = async () => {
    try {
      await navigator.share({ text, url: link("share") });
      track("share_native");
    } catch { /* closed the sheet */ }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link("link"));
      track("share_link");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  // A ready-to-paste text for a chat group (WhatsApp, Telegram): what the check found, then the link.
  const copyForChat = async () => {
    try {
      await navigator.clipboard.writeText(`${waText} ${link("wa")}`);
      track("share_wa");
      setWaCopied(true);
      setTimeout(() => setWaCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  // Instagram has no web link to post. A phone's share sheet takes an image, and Instagram (stories, posts, messages) is in it.
  // The story image is fetched when this block comes into view: Safari only lets a page share right after a tap.
  const box = useRef<HTMLDivElement>(null);
  const [story, setStory] = useState<Blob | null>(null);
  const [igSaved, setIgSaved] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!storyUrl || !el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      fetch(storyUrl).then((r) => (r.ok ? r.blob() : null)).then((b) => b && setStory(b)).catch(() => {});
    });
    io.observe(el);
    return () => io.disconnect();
  }, [storyUrl]);
  const shareStory = async () => {
    if (!storyUrl) return;
    const blob = story ?? (await fetch(storyUrl).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
    if (!blob) return;
    const file = new File([blob], storyName, { type: blob.type || "image/png" });
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${waText ?? text} ${link("ig")}` });
        track("share_ig");
      } catch { /* closed the sheet */ }
      return;
    }
    // No share sheet with files (a computer): save the image to post it from the phone.
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = storyName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    track("share_ig");
    setIgSaved(true);
  };

  const btn = "inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm text-paper transition-colors hover:border-sol-purple/60 hover:bg-sol-purple/10";
  return (
    <div ref={box} className={`flex flex-wrap items-center gap-2 ${className}`}>
      {storyUrl && copy.ig && (
        <button type="button" className={btn} onClick={shareStory}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
          {copy.ig}
        </button>
      )}
      {waText && copy.wa && (
        <button type="button" className={btn} onClick={copyForChat} aria-live="polite">{waCopied ? (copy.waCopied ?? copy.copied) : copy.wa}</button>
      )}
      <a className={btn} href={xHref} target="_blank" rel="noreferrer" onClick={() => track("share_x")}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
        {copy.x}
      </a>
      {canNative && <button type="button" className={btn} onClick={native}>{copy.native}</button>}
      <button type="button" className={btn} onClick={copyLink} aria-live="polite">{copied ? copy.copied : copy.copy}</button>
      {igSaved && copy.igSaved && <p className="w-full text-xs text-mute" role="status">{copy.igSaved}</p>}
    </div>
  );
}

const noSubscribe = () => () => {};
const hasNativeShare = () => typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
