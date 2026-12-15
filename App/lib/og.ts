import "server-only";
// What every share image needs: the fonts, the background art, and the facts of a stock read from its mints.
// The images are drawn with HTML on the server (next/og) at request time, so each one carries the current answer.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { stockByTicker } from "@/lib/compare";
import { shortIssuer } from "@/lib/summary";

const file = (p: string) => readFile(join(process.cwd(), p));

/**
 * Shippori Mincho Bold (SIL OFL 1.1), subset to the glyphs the cards use; Geist (SIL OFL 1.1) after it, for what the
 * subset lacks (@ and _ in X handles, arrows). Licenses: assets/fonts/*-OFL.txt
 */
export async function ogFonts() {
  const [shippori, geist] = await Promise.all([file("assets/fonts/ShipporiMincho-Bold-subset.ttf"), file("assets/fonts/Geist-Regular.ttf")]);
  return [
    { name: "Shippori", data: shippori, weight: 700 as const, style: "normal" as const },
    { name: "Geist", data: geist, weight: 400 as const, style: "normal" as const },
  ];
}

/** Background art made with OpenAI's image model for Tadashi (assets/og): glass cards lit in Solana purple and green, an empty seal. */
export async function ogArt(name: "card-bg" | "story-bg") {
  return `data:image/jpeg;base64,${(await file(`assets/og/${name}.jpg`)).toString("base64")}`;
}

export const OG = { ink: "#08070D", paper: "#F2EFFB", mute: "#A19CB8", line: "#2A2638", green: "#14F195", stop: "#FF8A8A", warn: "#F5B544", magenta: "#DC1FFF" } as const;
export const HANDLES = "@PerkOS_Tadashi · @PerkOS_Solana";

/** The facts a share image states for a stock: how many tokens, which ones a normal wallet can't buy, who can move them out. */
export async function stockFacts(ticker: string, es: boolean) {
  const stock = stockByTicker(ticker);
  const sym = stock?.ticker ?? ticker.toUpperCase();
  const name = stock?.name ?? sym;
  const rows = await Promise.all(
    (stock?.versions ?? []).slice(0, 5).map(async (v) => {
      const c = await solanaRpc.controls(v.mint).catch(() => null);
      const stop = Boolean(c?.frozenByDefault || c?.paused);
      const line = !c ? ""
        : c.frozenByDefault ? (es ? "no se puede comprar: solo wallets aprobadas" : "can't be bought: approved wallets only")
        : c.paused ? (es ? "no se puede comprar: transferencias en pausa" : "can't be bought: transfers paused")
        : c.canMoveAnyBalance ? (es ? "el emisor puede sacarlo de tu wallet" : "the issuer can move it out of your wallet")
        : (es ? "el emisor no puede sacarlo de tu wallet" : "the issuer can't move it out of your wallet");
      return { issuer: shortIssuer(v.issuer), stop, move: Boolean(c?.canMoveAnyBalance), read: Boolean(c), line };
    }),
  );
  const n = stock?.versions.length ?? 0;
  const blocked = rows.filter((r) => r.stop).length;
  const title = es ? `${name} en Solana: ${n} ${n === 1 ? "token" : "tokens"}.` : `${name} on Solana: ${n} ${n === 1 ? "token" : "tokens"}.`;
  const second = blocked ? (es ? "No todos se pueden comprar." : "Not all of them can be bought.") : (es ? "Mira qué puede hacer cada emisor." : "See what each issuer can do.");
  const when = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    .format(new Date())
    .replace(/[^\p{L}\p{N} .,:]/gu, " ");
  return { stock, sym, name, n, rows, blocked, title, second, when };
}
