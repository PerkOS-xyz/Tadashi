"use client";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

const HEX = "0123456789abcdef";

/**
 * The receipt being sealed: the real fingerprint resolves from noise, left to right, then Tadashi's 正 hanko lands
 * in magenta. The stamp says "anchored" only when the receipt really is anchored on Solana.
 */
export function ReceiptSeal({ root, anchored, network, labels }: { root: string; anchored: boolean; network?: string; labels: { sealed: string; anchored: string } }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(root);
  const [done, setDone] = useState(true);

  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const total = 16;
    const start = setTimeout(() => setDone(false), 0);
    const id = setInterval(() => {
      frame += 1;
      const locked = Math.floor((frame / total) * root.length);
      setShown(root.slice(0, locked) + Array.from({ length: root.length - locked }, () => HEX[Math.floor(Math.random() * 16)]).join(""));
      if (frame >= total) {
        clearInterval(id);
        setShown(root);
        setDone(true);
      }
    }, 40);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, [root, reduce]);

  return (
    <div className="flex items-start gap-4">
      <p className="num min-w-0 flex-1 break-all text-sm">{shown}</p>
      {done && (
        <motion.div
          initial={reduce ? false : { scale: 1.35, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: -8, opacity: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 26 }}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-lg border-2 border-sol-magenta text-sol-magenta shadow-[0_0_28px_-6px_var(--sol-magenta)]"
          title={anchored ? labels.anchored : labels.sealed}
        >
          <span className="font-display text-3xl leading-none">正</span>
          <span className="num -mt-1 text-center text-[7px] uppercase leading-tight tracking-[0.12em]">{anchored ? (network === "devnet" ? "Solana devnet" : "Solana") : "SHA-256"}</span>
        </motion.div>
      )}
    </div>
  );
}
