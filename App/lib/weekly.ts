// The weekly summary: at most five lines about the tokens a person holds and the stocks they follow — what the
// issuers changed, what their wallet holds, whether each followed stock's tokens can be bought. Facts only: no prices
// to chase, no advice. Pure; lib/weekly-read.ts gathers the data.
import { LOCALE, type Lang } from "@/lib/i18n";
import type { MintChange } from "@/lib/mint-watch";
import { mintChangeText } from "@/lib/mint-watch-text";
import { pick, shortIssuer } from "@/lib/summary";

export interface FollowedFact { ticker: string; name: string; total: number; approvalOnly: number; paused: number; unread: number }
export interface WeeklyInput {
  lang: Lang;
  from: Date;
  to: Date;
  changes: MintChange[];
  /** The remembered wallet: how many stock tokens, and on how many the issuer can move them out. Null: none given. */
  wallet: { count: number; movable: number; unread: number } | null;
  followed: FollowedFact[];
}
export interface Weekly { title: string; lines: string[] }

export const MAX_LINES = 5;

const day = (lang: Lang, d: Date) => new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", timeZone: "UTC" }).format(d);

export function composeWeekly(i: WeeklyInput): Weekly {
  const { lang } = i;
  const range = `${day(lang, i.from)} – ${day(lang, i.to)}`;
  const title = pick(lang, `Your week on Tadashi (${range})`, `Tu semana en Tadashi (${range})`, `Sua semana no Tadashi (${range})`, `Tadashiの1週間（${range}）`);
  const lines: string[] = [];

  // 1. What the issuers changed: the facts that matter most come first.
  if (i.changes.length) {
    for (const c of i.changes.slice(0, 2)) {
      const s = mintChangeText(lang, c);
      lines.push(`${c.symbol} (${shortIssuer(c.issuer)}): ${lang === "ja" ? s : s[0].toUpperCase() + s.slice(1)}${lang === "ja" ? "。" : "."}`);
    }
    const more = i.changes.length - 2;
    if (more > 0) lines.push(pick(lang, `And ${more} more change${more === 1 ? "" : "s"} in the rules: see them on the dashboard.`, `Y ${more} cambio${more === 1 ? "" : "s"} más en las reglas: míralos en el panel.`, `E mais ${more} mudança${more === 1 ? "" : "s"} nas regras: veja no painel.`, `ほかにもルール変更が${more}件あります。ダッシュボードで確認できます。`));
  } else {
    lines.push(pick(lang, "No issuer changed the rules of your tokens this week.", "Ningún emisor cambió las reglas de tus tokens esta semana.", "Nenhum emissor mudou as regras dos seus tokens nesta semana.", "今週、あなたのトークンのルールを変えた発行体はありません。"));
  }

  // 2. The wallet, in one line.
  if (i.wallet) {
    const { count, movable, unread } = i.wallet;
    lines.push(
      !count
        ? pick(lang, "Your wallet holds no stock tokens right now.", "Tu wallet no tiene tokens de acciones ahora.", "Sua carteira não tem tokens de ações agora.", "あなたのウォレットには現在、トークン化株式がありません。")
        : unread
          ? pick(lang, `Your wallet: ${count} stock tokens. Solana didn't answer for ${unread} of them this time.`, `Tu wallet: ${count} tokens de acciones. Solana no respondió por ${unread} de ellos esta vez.`, `Sua carteira: ${count} tokens de ações. A Solana não respondeu sobre ${unread} deles desta vez.`, `あなたのウォレット：トークン化株式${count}種類。今回、そのうち${unread}種類はSolanaから応答がありませんでした。`)
          : pick(lang, `Your wallet: ${count} stock tokens. On ${movable} of them the issuer can move the tokens out of your wallet.`, `Tu wallet: ${count} tokens de acciones. En ${movable} de ellos el emisor puede sacarlos de tu wallet.`, `Sua carteira: ${count} tokens de ações. Em ${movable} deles o emissor pode tirá-los da sua carteira.`, `あなたのウォレット：トークン化株式${count}種類。そのうち${movable}種類は、発行体がウォレットから移動できます。`),
    );
  }

  // 3. The stocks followed: can a normal wallet buy their tokens (by their rules; prices are on the stock page).
  for (const f of i.followed) {
    if (lines.length >= MAX_LINES) break;
    const open = f.total - f.approvalOnly - f.paused - f.unread;
    lines.push(
      f.unread === f.total
        ? pick(lang, `${f.name}: Solana didn't answer for its tokens this time.`, `${f.name}: Solana no respondió por sus tokens esta vez.`, `${f.name}: a Solana não respondeu sobre os tokens desta vez.`, `${f.name}：今回、トークンについてSolanaから応答がありませんでした。`)
        : pick(
            lang,
            `${f.name}: ${open} of ${f.total} tokens have no block for a normal wallet${f.approvalOnly ? `; ${f.approvalOnly} only for approved wallets` : ""}${f.paused ? `; ${f.paused} paused` : ""}.`,
            `${f.name}: ${open} de ${f.total} tokens no tienen bloqueo para una wallet normal${f.approvalOnly ? `; ${f.approvalOnly} solo para wallets aprobadas` : ""}${f.paused ? `; ${f.paused} en pausa` : ""}.`,
            `${f.name}: ${open} de ${f.total} tokens não têm bloqueio para uma carteira comum${f.approvalOnly ? `; ${f.approvalOnly} só para carteiras aprovadas` : ""}${f.paused ? `; ${f.paused} pausado${f.paused === 1 ? "" : "s"}` : ""}.`,
            `${f.name}：${f.total}種類のうち${open}種類は、通常のウォレットでの制限がありません${f.approvalOnly ? `。${f.approvalOnly}種類は承認済みウォレットのみ` : ""}${f.paused ? `。${f.paused}種類は一時停止中` : ""}。`,
          ),
    );
  }
  return { title, lines: lines.slice(0, MAX_LINES) };
}

/** The summary as one message: title, the lines, and the link back. */
export function weeklyText(w: Weekly, lang: Lang): string {
  const link = `https://www.tadashi.app/${lang}/app`;
  const note = pick(lang, "Not investment advice.", "No es consejo de inversión.", "Não é recomendação de investimento.", "投資助言ではありません。");
  return [w.title, "", ...w.lines.map((l) => `• ${l}`), "", `${link}`, note].join("\n");
}
