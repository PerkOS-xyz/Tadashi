import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { groupHolders, holderText, onCurve, parseSquadsMultisig, type Holder } from "@/lib/key-holders";

// Who holds the issuer's keys: a Squads multisig read from its bytes, and every kind of holder said plainly.
function multisig(threshold: number, members: number, timeLock: number, rentCollector = false) {
  const head = Buffer.alloc(78);
  createHash("sha256").update("account:Multisig").digest().copy(head, 0, 0, 8);
  head.writeUInt16LE(threshold, 72);
  head.writeUInt32LE(timeLock, 74);
  const mid = Buffer.alloc(16 + 1 + (rentCollector ? 32 : 0) + 1);
  mid[16] = rentCollector ? 1 : 0;
  const len = Buffer.alloc(4); len.writeUInt32LE(members);
  return Buffer.concat([head, mid, len, Buffer.alloc(33 * members)]);
}

describe("who holds the issuer's keys (lib/key-holders.ts)", () => {
  it("reads a Squads multisig: how many approve, of how many, and the waiting time", () => {
    expect(parseSquadsMultisig(multisig(3, 4, 7200))).toEqual({ threshold: 3, members: 4, timeLockSeconds: 7200 });
    expect(parseSquadsMultisig(multisig(3, 8, 0, true))).toEqual({ threshold: 3, members: 8, timeLockSeconds: 0 });
  });

  it("never reads another account as a multisig", () => {
    const other = multisig(3, 4, 0); other[0] ^= 0xff;
    expect(parseSquadsMultisig(other)).toBeNull();
    expect(parseSquadsMultisig(Buffer.alloc(50))).toBeNull();
    expect(parseSquadsMultisig(multisig(5, 4, 0))).toBeNull(); // more approvals than members: not real
  });

  it("says each kind of holder plainly, in every language", () => {
    const ms: Holder = { kind: "multisig", address: "a", threshold: 3, members: 4, timeLockSeconds: 7200 };
    expect(holderText("en", ms)).toBe("a multisig: 3 of 4 must approve, then a 2 h wait");
    expect(holderText("es", { ...ms, timeLockSeconds: 0 })).toBe("una multifirma: deben aprobar 3 de 4, sin espera");
    expect(holderText("ja", ms)).toBe("マルチシグ：4人中3人の承認が必要、その後2時間の待機");
    expect(holderText("en", { kind: "single-key", address: "b" })).toBe("one single key");
    expect(holderText("pt", { kind: "program", address: "c", program: "XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm" })).toBe("o programa da Ondo");
    expect(holderText("es", { kind: "program", address: "c", program: null })).toBe("un programa");
    expect(holderText("en", { kind: "unread", address: "d" })).toBe("not read right now");
  });

  it("groups the powers held by the same holder, and leaves out the ones nobody holds", () => {
    const ms: Holder = { kind: "multisig", address: "MS", threshold: 3, members: 4, timeLockSeconds: 0 };
    const key: Holder = { kind: "single-key", address: "K" };
    const groups = groupHolders({ mint: key, freeze: ms, move: { kind: "none" }, pause: ms, adjust: key });
    expect(groups).toEqual([{ roles: ["mint", "adjust"], holder: key }, { roles: ["freeze", "pause"], holder: ms }]);
    // Two vaults of a multisig with the same rules, or two accounts of one program, read as one line; two single keys never do.
    const ms2: Holder = { ...ms, address: "MS2" };
    expect(groupHolders({ freeze: ms, move: ms2 })).toEqual([{ roles: ["freeze", "move"], holder: ms }]);
    expect(groupHolders({ mint: key, adjust: { kind: "single-key", address: "K2" } })).toHaveLength(2);
    // Two unread keys are never merged as if they were the same holder.
    expect(groupHolders({ mint: { kind: "unread", address: "x" }, freeze: { kind: "unread", address: "x" } })).toHaveLength(2);
  });

  it("tells a key with a private key from a program-derived address (real issuer keys on Solana)", () => {
    const bytes = (a: string) => new PublicKey(a).toBytes();
    expect(onCurve(bytes("7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj"))).toBe(true); // xStocks: creates tokens
    expect(onCurve(bytes("Ui3bQKRdTzNRv21sPuXTgmzuz4dLh3sH3B9Y5sxapSR"))).toBe(true); // Securitize: moves, pauses
    expect(onCurve(bytes("JDq14BWvqCRFNu1krb12bcRpbGtJZ1FLEakMw6FdxJNs"))).toBe(false); // xStocks: Squads vault
    expect(onCurve(bytes("5aMNNLQJwAEeoemTEMkv5NVjqKwvvefRYCQ5Z67HFvEq"))).toBe(false); // xStocks: program-derived
    expect(onCurve(bytes("8WP8xVrxNmVsGi7WJNG2WHi16rRTFfZAapTyzkuLJTac"))).toBe(false); // Securitize: program-derived
  });
});
