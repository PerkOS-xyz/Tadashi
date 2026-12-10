import "server-only";
// Anchor adapter: one Memo-program transaction per receipt root, paid by the app's own key.
// ANCHOR_SECRET_KEY (JSON array) and ANCHOR_RPC_URL select the key and the network; devnet until Julio moves it.
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";
import type { Anchor } from "@/lib/core/types";

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const RPC = process.env.ANCHOR_RPC_URL || "https://api.devnet.solana.com";
const NETWORK = RPC.includes("devnet") ? "devnet" : "mainnet";

function key(): Keypair | null {
  const raw = process.env.ANCHOR_SECRET_KEY;
  if (!raw) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
}

export const anchorEnabled = () => Boolean(process.env.ANCHOR_SECRET_KEY);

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
