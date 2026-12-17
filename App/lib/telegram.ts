import "server-only";
// Telegram alerts: a person opens t.me/<bot>?start=<id> from the dashboard, and the bot then writes when an issuer
// changes the rules of what they hold or follow, plus a short summary every Monday before the US market opens.
// Off until the bot exists: TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_NAME and TELEGRAM_WEBHOOK_SECRET are set on the server.
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Lang } from "@/lib/i18n";
import type { MintChange } from "@/lib/mint-watch";
import { mintChangeText } from "@/lib/mint-watch-text";
import { kv } from "@/lib/stores/redis";
import { pick, shortIssuer } from "@/lib/summary";

export interface AlertSub {
  id: string;
  lang: Lang;
  tickers: string[];
  /** The remembered wallet, if the person added it: its tokens are watched too. */
  owner: string | null;
  /** The mints watched, fixed when subscribing and refreshed with each weekly summary. */
  mints: string[];
  chatId: number | null;
  createdAt: string;
}

const PREFIX = "tadashi:tg:sub:";
const PENDING_TTL = 86_400; // an unopened link works for a day

export const telegramConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_NAME && process.env.TELEGRAM_WEBHOOK_SECRET);
export const botLink = (id: string) => `https://t.me/${process.env.TELEGRAM_BOT_NAME}?start=${id}`;
export const webhookSecretOk = (req: Request) => {
  const want = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const a = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? ""), b = Buffer.from(want);
  return want.length >= 16 && a.length === b.length && timingSafeEqual(a, b);
};

export async function sendMessage(chatId: number, text: string): Promise<boolean> {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  return Boolean(res?.ok);
}

export async function readSub(id: string): Promise<AlertSub | null> {
  if (!/^[a-z0-9]{16}$/.test(id)) return null;
  const raw = await kv.get(`${PREFIX}${id}`);
  try { return raw ? (JSON.parse(raw) as AlertSub) : null; } catch { return null; }
}
export const saveSub = (s: AlertSub) => (s.chatId ? kv.setForever(`${PREFIX}${s.id}`, JSON.stringify(s)) : kv.set(`${PREFIX}${s.id}`, JSON.stringify(s), PENDING_TTL));
export const dropSub = (id: string) => kv.del(`${PREFIX}${id}`);
export const newSubId = () => randomBytes(8).toString("hex");

/** Every subscription that has a chat. */
export async function activeSubs(): Promise<AlertSub[]> {
  const keys = await kv.keys(`${PREFIX}*`);
  const subs = await Promise.all(keys.map((k) => readSub(k.slice(PREFIX.length))));
  return subs.filter((s): s is AlertSub => Boolean(s?.chatId));
}

/** The alert for one subscription: the changes in the mints it watches, in its language. Null when none. */
export function alertText(sub: Pick<AlertSub, "lang" | "mints">, changes: MintChange[]): string | null {
  const mine = changes.filter((c) => sub.mints.includes(c.mint));
  if (!mine.length) return null;
  const { lang } = sub;
  const head = pick(lang, "Tadashi: a rule changed in a token you hold or follow.", "Tadashi: cambió una regla en un token que tienes o sigues.", "Tadashi: uma regra mudou num token que você tem ou segue.", "Tadashi：保有またはフォロー中のトークンのルールが変わりました。");
  const lines = mine.slice(0, 6).map((c) => `• ${c.symbol} (${shortIssuer(c.issuer)}): ${mintChangeText(lang, c)}`);
  if (mine.length > 6) lines.push(pick(lang, `• And ${mine.length - 6} more.`, `• Y ${mine.length - 6} más.`, `• E mais ${mine.length - 6}.`, `• ほかに${mine.length - 6}件。`));
  return [head, "", ...lines, "", `https://www.tadashi.app/${lang}/app`].join("\n");
}

/** Bot replies, in the subscriber's language. */
export const botText = {
  linked: (lang: Lang) => pick(lang,
    "Done. Tadashi will write here when an issuer changes the rules of a token you hold or follow, and every Monday before the US market opens. Send /stop to end it.",
    "Listo. Tadashi te escribirá aquí cuando un emisor cambie las reglas de un token que tienes o sigues, y cada lunes antes de que abra el mercado de EE. UU. Envía /stop para terminar.",
    "Pronto. O Tadashi vai escrever aqui quando um emissor mudar as regras de um token que você tem ou segue, e toda segunda-feira antes da abertura do mercado dos EUA. Envie /stop para encerrar.",
    "設定しました。保有またはフォロー中のトークンのルールを発行体が変えたとき、そして毎週月曜日の米国市場の開始前に、Tadashiがここでお知らせします。終了するには /stop を送ってください。"),
  stopped: (lang: Lang) => pick(lang, "Stopped. Tadashi won't write here anymore.", "Listo, Tadashi ya no te escribirá aquí.", "Pronto, o Tadashi não vai mais escrever aqui.", "停止しました。Tadashiからのお知らせはもう届きません。"),
  unknown: (lang: Lang) => pick(lang,
    "Open the dashboard on tadashi.app and tap \"Get alerts on Telegram\" to start. /stop ends the alerts.",
    "Abre el panel en tadashi.app y toca \"Recibir avisos en Telegram\" para empezar. /stop termina los avisos.",
    "Abra o painel em tadashi.app e toque em \"Receber avisos no Telegram\" para começar. /stop encerra os avisos.",
    "tadashi.app のダッシュボードを開き、「Telegramでお知らせを受け取る」を押して始めてください。/stop でお知らせを終了します。"),
};
