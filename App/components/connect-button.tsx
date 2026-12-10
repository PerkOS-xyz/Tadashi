"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useWallet, walletEnabled } from "@/lib/wallet-store";

export interface ConnectCopy { connect: string; dashboard: string; disconnect: string }

/** Connect → the dashboard. Once connected: a link to it and a way out. */
export function ConnectButton(props: { lang: string; copy: ConnectCopy }) {
  if (!walletEnabled) return null;
  return <Inner {...props} />;
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function Inner({ lang, copy }: { lang: string; copy: ConnectCopy }) {
  const { ready, address, connect, disconnect } = useWallet();
  const router = useRouter();
  const asked = useRef(false);

  useEffect(() => {
    // Only the landing page moves on to the dashboard; anywhere else the visitor stays where they were.
    if (asked.current && address) {
      asked.current = false;
      if (window.location.pathname.replace(/\/$/, "") === `/${lang}`) router.push(`/${lang}/app`);
    }
  }, [address, lang, router]);

  if (!ready) return <span className="skeleton h-8 w-28" aria-hidden />;
  if (!address) {
    return (
      <button
        type="button"
        onClick={() => { asked.current = true; connect(); }}
        className="btn-shine whitespace-nowrap rounded-md bg-sol-purple px-2.5 py-1.5 text-xs font-medium text-white sm:px-3 sm:text-sm transition-colors duration-150 hover:bg-sol-purple/85"
      >
        {copy.connect}
      </button>
    );
  }
  return (
    <span className="flex items-center gap-2 text-sm">
      <Link href={`/${lang}/app`} className="whitespace-nowrap rounded-md border border-line px-3 py-1.5 hover:border-mute">
        {copy.dashboard} <span className="num text-mute">{short(address)}</span>
      </Link>
      <button type="button" onClick={disconnect} className="text-xs text-mute hover:text-paper">{copy.disconnect}</button>
    </span>
  );
}
