"use client";
import dynamic from "next/dynamic";

/** Mounts the wallet SDK in the browser only. */
export const WalletIsland = dynamic(() => import("@/components/wallet-root"), { ssr: false });
