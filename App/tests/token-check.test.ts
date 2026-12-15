import { describe, expect, it } from "vitest";
import { borrowedStock, checkToken } from "@/lib/token-check";

// "Is this the token I think it is?": checked against the 36 tokens Tadashi reads, never calling anything a scam.
const NVDAX = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const OTHER = "7x7k5WthBszs3rj6PTfMJiwZGbwe9S8BzATvcJowkK4M";

describe("the token check (lib/token-check.ts)", () => {
  it("recognises a token Tadashi reads", () => {
    expect(checkToken(NVDAX, null)).toMatchObject({ state: "covered", ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks", tokens: 4 });
  });

  it("shows the real ones when a token borrows the name, even with invisible characters", () => {
    const r = checkToken(OTHER, { isMint: true, name: "Tesla xStock", symbol: "TSLA​x" });
    expect(r).toMatchObject({ state: "lookalike", ticker: "TSLA", stock: "Tesla" });
    if (r.state === "lookalike") expect(r.official.map((o) => o.symbol)).toContain("TSLAx");
    expect(borrowedStock("Nvidia Ondo", null)?.ticker).toBe("NVDA");
    expect(borrowedStock(null, "spyx")?.ticker).toBe("SPY");
  });

  it("says a token is not on the list, without calling it fake", () => {
    expect(checkToken(OTHER, { isMint: true, name: "Bonk", symbol: "BONK" })).toEqual({ state: "not-listed", name: "Bonk", symbol: "BONK" });
    expect(checkToken(OTHER, { isMint: true, name: null, symbol: null })).toEqual({ state: "not-listed", name: null, symbol: null });
  });

  it("tells a wallet or another account from a token, and says when Solana did not answer", () => {
    expect(checkToken(OTHER, { isMint: false, name: null, symbol: null })).toEqual({ state: "not-a-token" });
    expect(checkToken(OTHER, null)).toEqual({ state: "unread" });
  });
});
