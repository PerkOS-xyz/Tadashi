"use client";
import { useState } from "react";
import { track } from "@/components/track";
import { toggleFollow } from "@/lib/follow";
import { saveFollowed, useFollowed } from "@/lib/follow-store";

/** "Follow" on a stock page: the stock shows up in the dashboard and in the weekly summary, without holding it. */
export function FollowButton({ ticker, labels }: { ticker: string; labels: { follow: string; following: string; full: string } }) {
  const followed = useFollowed();
  const [full, setFull] = useState(false);
  const on = followed.includes(ticker);
  const click = () => {
    const r = toggleFollow(followed, ticker);
    setFull(r.full);
    if (r.full) return;
    saveFollowed(r.list);
    if (!on) track("follow_stock");
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={click} aria-pressed={on}
        className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-sol-green/50 bg-sol-green/10 text-sol-green" : "border-line text-paper hover:border-sol-purple/60"}`}>
        {on ? `✓ ${labels.following}` : `+ ${labels.follow}`}
      </button>
      {full && <span className="text-xs text-amber-300" role="status">{labels.full}</span>}
    </span>
  );
}
