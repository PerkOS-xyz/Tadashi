import "server-only";
// Anchor adapter: one Memo-program transaction per receipt root, paid by the app's own key.
// ANCHOR_SECRET_KEY (JSON byte array or base58 wallet export) is the paying key. ANCHOR_NETWORK ("mainnet" | "devnet") picks the network;
// ANCHOR_RPC_URL overrides the node (otherwise SOLANA_RPC_URL on mainnet, or the public node of that network).
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";
import type { Anchor } from "@/lib/core/types";

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const NETWORK: "mainnet" | "devnet" =
  process.env.ANCHOR_NETWORK === "mainnet" || process.env.ANCHOR_NETWORK === "devnet"
    ? process.env.ANCHOR_NETWORK
    : (process.env.ANCHOR_RPC_URL ?? "devnet").includes("devnet") ? "devnet" : "mainnet";
const RPC =
  process.env.ANCHOR_RPC_URL ||
  (NETWORK === "mainnet" ? process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com");

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Base58 to bytes (the format Phantom and Solflare export private keys in). */
function fromBase58(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of text) {
    let carry = B58.indexOf(ch);
    if (carry < 0) throw new Error("ANCHOR_SECRET_KEY: not base58");
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const ch of text) {
    if (ch !== "1") break;
    bytes.push(0);
  }
  return Uint8Array.from(bytes.reverse());
}

/** The paying key: a JSON byte array (solana-keygen) or a base58 string (wallet export). */
function key(): Keypair | null {
  const raw = process.env.ANCHOR_SECRET_KEY?.trim();
  if (!raw) return null;
  return Keypair.fromSecretKey(raw.startsWith("[") ? Uint8Array.from(JSON.parse(raw) as number[]) : fromBase58(raw));
}

export const anchorEnabled = () => Boolean(process.env.ANCHOR_SECRET_KEY);

/** The anchor key's address and SOL balance, for the health check (each anchor costs about 0.000005 SOL). */
export async function anchorBalance(): Promise<{ network: string; address: string; sol: number } | null> {
  const kp = key();
  if (!kp) return null;
  const lamports = await new Connection(RPC, "confirmed").getBalance(kp.publicKey);
  return { network: NETWORK, address: kp.publicKey.toBase58(), sol: lamports / 1e9 };
}

export const solanaMemo: Anchor = {
  network: NETWORK,
  async anchor(text) {
    const kp = key();
    if (!kp) throw new Error("anchor key not set");
    const conn = new Connection(RPC, "confirmed");
    const ix = new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [{ pubkey: kp.publicKey, isSigner: true, isWritable: false }], data: Buffer.from(text, "utf8") });
    const signature = await sendAndConfirmTransaction(conn, new Transaction().add(ix), [kp], { commitment: "confirmed" });
    const cluster = NETWORK === "devnet" ? "?cluster=devnet" : "";
    return { signature, url: `https://solscan.io/tx/${signature}${cluster}` };
  },
};
