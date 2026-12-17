import { expect, it, vi } from "vitest";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

// Anyone can open any number of token accounts for a wallet: reading its history must not cost one request for each.
vi.mock("server-only", () => ({}));
let signatureReads = 0;
const mint = SOLANA_STOCKS[0].versions[0].mint;
vi.mock("@/lib/adapters/solana-rpc", () => ({
  rpcRead: async (method: string) => {
    if (method === "getTokenAccountsByOwner") return { value: Array.from({ length: 500 }, (_, i) => ({ pubkey: `acc${i}`, account: { data: { parsed: { info: { mint } } } } })) };
    if (method === "getSignaturesForAddress") signatureReads++;
    return [];
  },
}));
const { walletHistory } = await import("@/lib/history-read");

it("looks at a bounded number of accounts and says the list is not complete", async () => {
  expect((await walletHistory("w")).capped).toBe(true);
  expect(signatureReads).toBeLessThanOrEqual(40);
});
