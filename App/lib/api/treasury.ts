import "server-only";
// Where payments go. The address is public; its key is never on the server. TADASHI_TREASURY_WALLET can point to another
// wallet, or be set to "off" to switch off paying (plans from the API, and single calls with x402).
import { isAddress } from "@/lib/api/pay";

/** PerkOS's treasury wallet on Solana mainnet. */
export const TREASURY_WALLET = "4uremahnJMbAiKJZV5zmftaYhjc78hX2jcGvtPqh2txv";

export function treasuryWallet(): string | null {
  const a = (process.env.TADASHI_TREASURY_WALLET ?? "").trim();
  if (!a) return TREASURY_WALLET;
  // Set but not an address ("off", a typo): paying is off rather than going to a wrong place.
  return isAddress(a) ? a : null;
}
