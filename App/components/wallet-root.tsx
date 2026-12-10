"use client";
// Dynamic owns the wallet connection (Phantom, Solflare, Backpack, email wallets). Same Dynamic project as Miokuri.
// Loaded only in the browser; it publishes the wallet to lib/wallet-store.
import { useEffect } from "react";
import { DynamicContextProvider, useDynamicContext } from "@dynamic-labs/sdk-react-core";
import { SolanaWalletConnectors } from "@dynamic-labs/solana";
import { setWalletState } from "@/lib/wallet-store";

const ENV_ID = process.env.NEXT_PUBLIC_DYNAMIC_ENV_ID || "";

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
  useEffect(() => {
    setWalletState({
      ready: sdkHasLoaded,
      address,
      connect: () => setShowAuthFlow(true),
      disconnect: () => { void handleLogOut(); },
    });
  }, [sdkHasLoaded, address, setShowAuthFlow, handleLogOut]);
  return null;
}
