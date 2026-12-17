// Checks a short message a wallet signed: the exact text, recent, with a valid ed25519 signature. Nothing is sent to
// Solana. Each use has its own text, so a signature given for one thing can't be used for another. Pure: no I/O.
import { createHash } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";

export const SIGNED_WITHIN_MS = 5 * 60_000;

/**
 * What identifies a signed request, to let it through once: who signed and the exact text. Never the signature as it
 * arrived: the same one can be written in base64 in several ways, and each would look new.
 */
export const signedOnce = (address: string, message: string) => createHash("sha256").update(`${address}\n${message}`).digest("hex");
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** `build` makes the message this use expects for a time. The message must end with "\nTime: <ISO time>". */
export function verifyWalletMessage(address: string, message: string, signatureB64: string, build: (isoTime: string) => string, now = Date.now()): boolean {
  if (!ADDRESS.test(address)) return false;
  const time = /\nTime: (.+)$/.exec(message)?.[1];
  if (!time || message !== build(time)) return false;
  const at = Date.parse(time);
  if (!Number.isFinite(at) || Math.abs(now - at) > SIGNED_WITHIN_MS) return false;
  try {
    const sig = Uint8Array.from(Buffer.from(signatureB64, "base64"));
    return sig.length === 64 && ed25519.verify(sig, new TextEncoder().encode(message), new PublicKey(address).toBytes());
  } catch {
    return false;
  }
}
