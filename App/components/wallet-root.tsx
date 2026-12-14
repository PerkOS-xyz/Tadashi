"use client";
// Dynamic owns the wallet connection (Phantom, Solflare, Backpack, email wallets). Same Dynamic project as Miokuri.
// Loaded only in the browser; it publishes the wallet to lib/wallet-store.
import { useEffect } from "react";
import { DynamicContextProvider, useDynamicContext } from "@dynamic-labs/sdk-react-core";
import { SolanaWalletConnectors, isSolanaWallet } from "@dynamic-labs/solana";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import { track } from "@/components/track";
import { setWalletState } from "@/lib/wallet-store";

const ENV_ID = process.env.NEXT_PUBLIC_DYNAMIC_ENV_ID || "";
// The official public node refuses requests that come from a browser (HTTP 403); this one accepts them.
const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://solana-rpc.publicnode.com";

export default function WalletRoot() {
  if (!ENV_ID) return null;
  return (
    <DynamicContextProvider
      settings={{ environmentId: ENV_ID, walletConnectors: [SolanaWalletConnectors], appName: "Tadashi", initialAuthenticationMode: "connect-only" }}
    >
      <Bridge />
    </DynamicContextProvider>
  );
}

function Bridge() {
  const { primaryWallet, setShowAuthFlow, handleLogOut, sdkHasLoaded } = useDynamicContext();
  const address = primaryWallet?.address ?? null;
  // Counted once per tab; the address itself is never sent.
  useEffect(() => { if (address) track("wallet_connected", { once: "session" }); }, [address]);
  useEffect(() => {
    setWalletState({
      ready: sdkHasLoaded,
      address,
      connect: () => setShowAuthFlow(true),
      disconnect: () => { void handleLogOut(); },
      signAndSend: async (txBase64: string) => {
        if (!primaryWallet || !isSolanaWallet(primaryWallet)) throw new Error("connect a Solana wallet first");
        const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
        const signed = await (await primaryWallet.getSigner()).signTransaction(tx);
        const conn = new Connection(RPC, "confirmed");
        const signature = await conn.sendRawTransaction(signed.serialize(), { maxRetries: 3 });
        const { blockhash, lastValidBlockHeight } = { blockhash: tx.message.recentBlockhash, lastValidBlockHeight: (await conn.getBlockHeight()) + 150 };
        const res = await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
        if (res.value.err) throw new Error("the transaction failed on chain");
        return signature;
      },
      signTransaction: async (txBase64: string) => {
        if (!primaryWallet || !isSolanaWallet(primaryWallet)) throw new Error("connect a Solana wallet first");
        const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0)));
        const signed = await (await primaryWallet.getSigner()).signTransaction(tx);
        let bin = "";
        for (const b of signed.serialize()) bin += String.fromCharCode(b);
        return btoa(bin);
      },
    });
  }, [sdkHasLoaded, address, setShowAuthFlow, handleLogOut, primaryWallet]);
  return null;
}
