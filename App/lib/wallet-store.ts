"use client";
// The page's view of the wallet. Dynamic writes it (components/wallet-root.tsx); everything else only reads it,
// so no component needs Dynamic during server rendering.
import { useSyncExternalStore } from "react";

export const walletEnabled = Boolean(process.env.NEXT_PUBLIC_DYNAMIC_ENV_ID);

export interface WalletState {
  ready: boolean; // the wallet SDK has loaded in this browser
  address: string | null;
  connect: () => void;
  disconnect: () => void;
  /** Signs a base64 transaction in the user's wallet, sends it and waits for confirmation. Returns the signature. */
  signAndSend: (txBase64: string) => Promise<string>;
  /** Signs a base64 transaction in the user's wallet and returns it signed (base64), without sending it. */
  signTransaction: (txBase64: string) => Promise<string>;
  /** Signs a text message (no transaction, nothing moves) and returns the signature as base64. */
  signMessage: (message: string) => Promise<string>;
}

const noop = () => {};
const SERVER: WalletState = { ready: false, address: null, connect: noop, disconnect: noop, signAndSend: () => Promise.reject(new Error("no wallet")), signTransaction: () => Promise.reject(new Error("no wallet")), signMessage: () => Promise.reject(new Error("no wallet")) };
let state: WalletState = SERVER;
const listeners = new Set<() => void>();

export function setWalletState(next: WalletState) {
  state = next;
  listeners.forEach((l) => l());
}

export function useWallet(): WalletState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => SERVER,
  );
}
