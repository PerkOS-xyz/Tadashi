import { describe, expect, it } from "vitest";
import { browserNodes, findAnchor } from "@/lib/anchor-verify";

const ROOT = "a25a4a83ec70aea010c80eedb5b8e93c5baa14ac48d23b765f4c3b929a2b06f7";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const tx = (memo: string, err: unknown = null) => ({ result: { meta: { err }, transaction: { message: { instructions: [{ program: "spl-memo", parsed: memo }] } } } });
const net = (answers: Record<string, () => Response | never>) => {
  const asked: string[] = [];
  const fetchFn = (async (url: string) => {
    asked.push(url);
    return answers[url]();
  }) as unknown as typeof fetch;
  return { asked, fetchFn };
};
const A = "https://node-a.example";
const B = "https://node-b.example";

describe("verifying a receipt on Solana from the browser (lib/anchor-verify.ts)", () => {
  it("asks a node that accepts browsers before the official one, and the visitor's own node first", () => {
    expect(browserNodes("mainnet", undefined)).toEqual(["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"]);
    expect(browserNodes("mainnet", "https://my.node")[0]).toBe("https://my.node");
    expect(browserNodes("devnet", "https://my.node")).toEqual(["https://api.devnet.solana.com"]);
  });

  it("finds the fingerprint on the second node when the first refuses the browser (HTTP 403)", async () => {
    const { asked, fetchFn } = net({ [A]: () => json({ error: { code: 403, message: "Access forbidden" } }, 403), [B]: () => json(tx(`tadashi:${ROOT}`)) });
    expect(await findAnchor("sig", "mainnet", ROOT, fetchFn, [A, B])).toEqual({ state: "found", node: B });
    expect(asked).toEqual([A, B]);
  });

  it("a refusal is never reported as 'not on Solana': with no answer at all, nothing was checked", async () => {
    const { fetchFn } = net({ [A]: () => json({}, 403), [B]: () => { throw new TypeError("Failed to fetch"); } });
    expect(await findAnchor("sig", "mainnet", ROOT, fetchFn, [A, B])).toEqual({ state: "unreachable", node: null });
  });

  it("says 'missing' only when a node answered and doesn't have the transaction", async () => {
    const { fetchFn } = net({ [A]: () => json({}, 429), [B]: () => json({ result: null }) });
    expect((await findAnchor("sig", "mainnet", ROOT, fetchFn, [A, B])).state).toBe("missing");
  });

  it("says 'mismatch' when the memo carries another fingerprint or the transaction failed", async () => {
    const other = net({ [A]: () => json(tx("tadashi:" + "0".repeat(64))) });
    expect((await findAnchor("sig", "mainnet", ROOT, other.fetchFn, [A])).state).toBe("mismatch");
    const failed = net({ [A]: () => json(tx(`tadashi:${ROOT}`, { InstructionError: [0, "Custom"] })) });
    expect((await findAnchor("sig", "mainnet", ROOT, failed.fetchFn, [A])).state).toBe("mismatch");
  });

  it("treats a rate limit sent as HTTP 200 with an error body as no answer", async () => {
    const { fetchFn } = net({ [A]: () => json({ error: { code: 429 } }), [B]: () => json(tx(`tadashi:${ROOT}`)) });
    expect((await findAnchor("sig", "mainnet", ROOT, fetchFn, [A, B])).state).toBe("found");
  });
});
