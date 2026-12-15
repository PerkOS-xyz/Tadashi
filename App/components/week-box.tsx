"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/components/track";
import { dict, type Lang } from "@/lib/i18n";
import { saveFollowed, useFollowed } from "@/lib/follow-store";

interface Week { title: string; lines: string[]; text: string; followed: { ticker: string; name: string }[] }

/**
 * "Your week": the stocks followed, the weekly summary of the wallet shown and those stocks (five lines, to copy or
 * send), and Telegram alerts when the bot is on. Nothing here is kept on a server unless the person asks for alerts.
 */
export function WeekBox({ lang, owner }: { lang: Lang; owner: string | null }) {
  const t = dict(lang);
  const followed = useFollowed();
  const [week, setWeek] = useState<Week | null>(null);
  const [copied, setCopied] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [alertState, setAlertState] = useState<"idle" | "busy" | "failed">("idle");
  const key = `${owner ?? ""}|${followed.join(",")}`;

  useEffect(() => {
    if (!owner && !followed.length) return;
    let live = true;
    const q = new URLSearchParams({ lang, tickers: followed.join(",") });
    if (owner) q.set("owner", owner);
    fetch(`/api/weekly?${q}`).then((r) => (r.ok ? r.json() : null)).then((w) => { if (live) setWeek(w); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key is owner + followed
  }, [key, lang]);

  useEffect(() => {
    let live = true;
    fetch("/api/alerts").then((r) => r.json()).then((a) => { if (live) setTelegram(Boolean(a.telegram)); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const copy = async () => {
    if (!week) return;
    await navigator.clipboard.writeText(week.text).catch(() => {});
    track("weekly_copied");
    setCopied(true); setTimeout(() => setCopied(false), 1600);
  };
  const alerts = async () => {
    setAlertState("busy");
    track("alerts_started");
    const r = await fetch("/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, tickers: followed, owner }) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r?.link) { setAlertState("failed"); return; }
    setAlertState("idle");
    window.open(r.link, "_blank", "noopener");
  };
  const names = new Map((week?.followed ?? []).map((f) => [f.ticker, f.name]));

  return (
    <section id="week" className="mt-8 scroll-mt-24 rounded-2xl border border-line bg-panel/60 p-5">
      <h2 className="font-display text-xl font-bold">{t.weekTitle}</h2>
      <p className="mt-1 text-xs uppercase tracking-wider text-mute">{t.followTitle}</p>
      {followed.length ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {followed.map((tk) => (
            <li key={tk} className="flex items-center gap-1 rounded-full border border-line py-1 pl-3 pr-1 text-sm">
              <Link href={`/${lang}/s/${tk}`} className="hover:text-purple-light">{names.get(tk) ?? tk}</Link>
              <button type="button" onClick={() => saveFollowed(followed.filter((x) => x !== tk))} aria-label={`${t.unfollow} ${tk}`} className="rounded-full px-2 text-mute hover:text-paper">×</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-mute">{t.followNone}</p>
      )}

      {(owner || followed.length > 0) && (
        <div className="mt-4 rounded-xl border border-line bg-ink/40 p-4">
          {week ? (
            <>
              <p className="text-sm font-medium text-paper">{week.title}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {week.lines.map((l) => <li key={l} className="flex gap-2"><span aria-hidden className="text-sol-green">•</span><span>{l}</span></li>)}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <button type="button" onClick={copy} className="rounded-md border border-line px-3 py-1.5 text-paper hover:border-mute">{copied ? t.weekCopied : t.weekCopy}</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(week.text)}`} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line px-3 py-1.5 text-paper hover:border-mute">{t.weekWa}</a>
              </div>
            </>
          ) : (
            <div className="skeleton h-24 rounded-lg" />
          )}
        </div>
      )}

      {telegram && (owner || followed.length > 0) && (
        <div className="mt-4">
          <button type="button" onClick={alerts} disabled={alertState === "busy"} className="rounded-md bg-sol-purple px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">{t.alertsBtn}</button>
          <p className="mt-2 max-w-2xl text-xs text-mute">{t.alertsNote}</p>
          {alertState === "failed" && <p className="mt-1 text-xs text-amber-300" role="alert">{t.verifyUnread}</p>}
        </div>
      )}
    </section>
  );
}
