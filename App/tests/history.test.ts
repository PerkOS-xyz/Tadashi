import { describe, expect, it } from "vitest";
import { CSV_HEADER, rowsFromTx, toCsv, USDC, type ParsedTx } from "@/lib/history";

// A wallet's movements for an accountant: a price in USD only when the other side was USDC alone.
const OWNER = "CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED";
const NVDAX = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const bal = (mint: string, amount: number, decimals: number, owner = OWNER) => ({ owner, mint, uiTokenAmount: { amount: String(amount), decimals } });
const tx = (pre: ReturnType<typeof bal>[], post: ReturnType<typeof bal>[], sol: [number, number] = [1e9, 1e9 - 5000], extra: Partial<ParsedTx["meta"]> = {}): ParsedTx => ({
  blockTime: 1_797_000_000,
  meta: { err: null, fee: 5000, preBalances: [sol[0]], postBalances: [sol[1]], preTokenBalances: pre, postTokenBalances: post, ...extra },
  transaction: { signatures: ["sig1"], message: { accountKeys: [{ pubkey: OWNER }] } },
});

describe("wallet history (lib/history.ts)", () => {
  it("a USDC → stock token swap is a buy with its price", () => {
    const [r] = rowsFromTx(tx([bal(USDC, 100_000_000, 6), bal(NVDAX, 0, 8)], [bal(USDC, 50_000_000, 6), bal(NVDAX, 40_000_000, 8)]), OWNER);
    expect(r).toMatchObject({ type: "buy", ticker: "NVDA", symbol: "NVDAx", tokens: 0.4, usd: 50, usdPerToken: 125, networkFeeSol: 0.000005 });
    expect(r.date).toBe(new Date(1_797_000_000_000).toISOString());
  });

  it("selling for USDC is a sell", () => {
    const [r] = rowsFromTx(tx([bal(USDC, 0, 6), bal(NVDAX, 40_000_000, 8)], [bal(USDC, 49_000_000, 6), bal(NVDAX, 0, 8)]), OWNER);
    expect(r).toMatchObject({ type: "sell", tokens: 0.4, usd: 49 });
  });

  it("paid with another token or with SOL: a buy, but no made-up USD", () => {
    expect(rowsFromTx(tx([bal(BONK, 1000, 5), bal(NVDAX, 0, 8)], [bal(BONK, 0, 5), bal(NVDAX, 40_000_000, 8)]), OWNER)[0]).toMatchObject({ type: "buy", usd: null, usdPerToken: null });
    expect(rowsFromTx(tx([bal(NVDAX, 0, 8)], [bal(NVDAX, 40_000_000, 8)], [1e9, 5e8]), OWNER)[0]).toMatchObject({ type: "buy", usd: null });
  });

  it("a transfer is received or sent; other wallets, failed and unrelated transactions give nothing", () => {
    expect(rowsFromTx(tx([bal(NVDAX, 0, 8)], [bal(NVDAX, 10_000_000, 8)]), OWNER)[0]).toMatchObject({ type: "received", tokens: 0.1, usd: null });
    expect(rowsFromTx(tx([bal(NVDAX, 10_000_000, 8)], [bal(NVDAX, 0, 8)]), OWNER)[0]).toMatchObject({ type: "sent" });
    expect(rowsFromTx(tx([bal(NVDAX, 0, 8, "someoneElse")], [bal(NVDAX, 5, 8, "someoneElse")]), OWNER)).toEqual([]);
    expect(rowsFromTx(tx([bal(USDC, 1, 6)], [bal(USDC, 2, 6)]), OWNER)).toEqual([]);
    expect(rowsFromTx(tx([bal(NVDAX, 0, 8)], [bal(NVDAX, 1, 8)], undefined, { err: { InstructionError: [0, "x"] } }), OWNER)).toEqual([]);
    expect(rowsFromTx(null, OWNER)).toEqual([]);
  });

  it("writes a CSV an accountant's spreadsheet opens", () => {
    const rows = rowsFromTx(tx([bal(USDC, 100_000_000, 6), bal(NVDAX, 0, 8)], [bal(USDC, 50_000_000, 6), bal(NVDAX, 40_000_000, 8)]), OWNER);
    const csv = toCsv(rows).trim().split("\n");
    expect(csv[0]).toBe(CSV_HEADER.join(","));
    expect(csv[1]).toBe(`${new Date(1_797_000_000_000).toISOString()},sig1,NVDA,NVDAx,xStocks,buy,0.4,50,125,0.000005`);
    expect(toCsv([{ ...rows[0], issuer: 'A "quoted", name' }])).toContain('"A ""quoted"", name"');
  });
});
