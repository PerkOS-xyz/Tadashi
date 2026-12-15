import "server-only";
// What every share image needs: the fonts, the background art, and the facts of a stock read from its mints.
// The images are drawn with HTML on the server (next/og) at request time, so each one carries the current answer.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { stockByTicker } from "@/lib/compare";
import { LOCALE, type Lang } from "@/lib/i18n";
import { pick, shortIssuer } from "@/lib/summary";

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
export async function stockFacts(ticker: string, lang: Lang) {
  const stock = stockByTicker(ticker);
  const sym = stock?.ticker ?? ticker.toUpperCase();
  const name = stock?.name ?? sym;
  const rows = await Promise.all(
    (stock?.versions ?? []).slice(0, 5).map(async (v) => {
      const c = await solanaRpc.controls(v.mint).catch(() => null);
      const stop = Boolean(c?.frozenByDefault || c?.paused);
      const line = !c ? ""
        : c.frozenByDefault ? pick(lang, "can't be bought: approved wallets only", "no se puede comprar: solo wallets aprobadas", "não pode ser comprado: só carteiras aprovadas", "購入できません：承認済みウォレットのみ")
        : c.paused ? pick(lang, "can't be bought: transfers paused", "no se puede comprar: transferencias en pausa", "não pode ser comprado: transferências pausadas", "購入できません：送金が一時停止中")
        : c.canMoveAnyBalance ? pick(lang, "the issuer can move it out of your wallet", "el emisor puede sacarlo de tu wallet", "o emissor pode tirá-lo da sua carteira", "発行体はウォレットから移動できます")
        : pick(lang, "the issuer can't move it out of your wallet", "el emisor no puede sacarlo de tu wallet", "o emissor não pode tirá-lo da sua carteira", "発行体はウォレットから移動できません");
      return { issuer: shortIssuer(v.issuer), stop, move: Boolean(c?.canMoveAnyBalance), read: Boolean(c), line };
    }),
  );
  const n = stock?.versions.length ?? 0;
  const blocked = rows.filter((r) => r.stop).length;
  const tokens = `${n} ${n === 1 ? "token" : "tokens"}`;
  const title = pick(lang, `${name} on Solana: ${tokens}.`, `${name} en Solana: ${tokens}.`, `${name} na Solana: ${tokens}.`, `Solana上の${name}：トークンは${n}種類。`);
  const second = blocked
    ? pick(lang, "Not all of them can be bought.", "No todos se pueden comprar.", "Nem todos podem ser comprados.", "すべてが購入できるわけではありません。")
    : pick(lang, "See what each issuer can do.", "Mira qué puede hacer cada emisor.", "Veja o que cada emissor pode fazer.", "発行体ごとにできることを確認できます。");
  const when = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    .format(new Date())
    .replace(/[^\p{L}\p{N} .,:]/gu, " ");
  return { stock, sym, name, n, rows, blocked, title, second, when };
}
