import "server-only";
// Aun's answers: the same facts the pages show, said in a sentence or two. Aun reads and explains; it never buys,
// sells or signs. When the answer lives on a page (the buy panel, the dashboard), it says where and the app goes there.
import { getCheck } from "@/lib/check";
import { getHoldings } from "@/lib/holdings";
import type { Lang } from "@/lib/i18n";
import { groupHolders, holderText, roleText } from "@/lib/key-holders";
import { keyHolders } from "@/lib/key-holders-read";
import { readChanges, watchInfo } from "@/lib/mint-watch-store";
import { mintChangeText } from "@/lib/mint-watch-text";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { buyFact, issuerFact, pick, priceFact, shortIssuer, verdictText, walletVerdict } from "@/lib/summary";
import { understand, type AunAsk } from "@/lib/aun/understand";

export interface AunReply { ask: AunAsk; text: string; go: string | null; ticker: string | null; amount: number | null }

const DEFAULT_AMOUNT = 50;

const help = (lang: Lang) => pick(lang,
  "I'm Aun. Ask me to check a stock, like \"check Nvidia at fifty dollars\". Then ask: which one can't I buy, what can the issuer do, what am I paying, or who holds the keys.",
  "Soy Aun. Pídeme revisar una acción, como \"revisa Nvidia con cincuenta dólares\". Después pregunta: cuál no puedo comprar, qué puede hacer el emisor, cuánto estoy pagando o quién tiene las llaves.",
  "Sou o Aun. Peça para eu verificar uma ação, como \"verifique Nvidia com cinquenta dólares\". Depois pergunte: qual não posso comprar, o que o emissor pode fazer, quanto estou pagando ou quem tem as chaves.",
  "Aunです。「エヌビディアを50ドルで確認」のように、銘柄の確認を頼んでください。そのあと「どれが買えない？」「発行体は何ができる？」「いくら払う？」「鍵は誰が持っている？」と聞けます。");

export async function answer(o: { text: string; lang: Lang; ticker: string | null; amount: number | null; owner: string | null; now: Date }): Promise<AunReply> {
  const { lang, now } = o;
  const u = understand(o.text, lang);
  const ticker = u.ticker ?? o.ticker;
  const amount = u.amount ?? (u.ticker ? DEFAULT_AMOUNT : o.amount) ?? DEFAULT_AMOUNT;
  const stock = ticker ? SOLANA_STOCKS.find((s) => s.ticker === ticker) : null;
  const page = stock ? `/${lang}/s/${stock.ticker}?amount=${amount}` : null;
  const reply = (text: string, go: string | null = null): AunReply => ({ ask: u.ask, text, go, ticker: stock?.ticker ?? null, amount: stock ? amount : null });
  const needStock = () => reply(pick(lang, "Which stock? Say, for example, \"check Tesla at fifty dollars\".", "¿Qué acción? Di, por ejemplo, \"revisa Tesla con cincuenta dólares\".", "Qual ação? Diga, por exemplo, \"verifique Tesla com cinquenta dólares\".", "どの銘柄ですか？例：「テスラを50ドルで確認」"));

  if (u.ask === "help") return reply(help(lang));

  if (u.ask === "buy") {
    return reply(pick(lang,
      "I never buy or sign for you. The buy panel shows a fresh price from Jupiter; then it's your wallet and your signature.",
      "Yo nunca compro ni firmo por ti. El panel de compra te muestra un precio nuevo de Jupiter; después es tu wallet y tu firma.",
      "Eu nunca compro nem assino por você. O painel de compra mostra um preço novo da Jupiter; depois é a sua carteira e a sua assinatura.",
      "私が代わりに購入や署名をすることはありません。購入パネルにJupiterの最新価格が表示されます。そのあとは、あなたのウォレットで、あなた自身が署名します。"), page ? `${page}#buy` : null);
  }

  if (u.ask === "wallet" || u.ask === "sell") {
    if (!o.owner) return reply(pick(lang, "Open your dashboard and connect or paste your wallet. Then ask me again.", "Abre tu panel y conecta o pega tu wallet. Luego pregúntame de nuevo.", "Abra o seu painel e conecte ou cole a sua carteira. Depois me pergunte de novo.", "ダッシュボードを開いて、ウォレットを接続するか、アドレスを貼り付けてください。そのあと、もう一度聞いてください。"), `/${lang}/app`);
    const h = await getHoldings(o.owner, now).catch(() => null);
    if (!h) return reply(pick(lang, "Solana didn't answer just now. Try again in a minute.", "Solana no respondió ahora. Intenta en un minuto.", "A Solana não respondeu agora. Tente em um minuto.", "Solanaから応答がありませんでした。1分後にもう一度お試しください。"));
    if (u.ask === "sell") {
      return reply(pick(lang,
        "On your dashboard, each token has \"Can I sell?\": Jupiter quotes it, and if you sell, you sign in your wallet.",
        "En tu panel, cada token tiene \"¿Puedo vender?\": Jupiter lo cotiza, y si vendes, firmas tú en tu wallet.",
        "No seu painel, cada token tem \"Posso vender?\": a Jupiter cota, e se você vender, assina na sua carteira.",
        "ダッシュボードの各トークンに「売れますか？」があります。Jupiterが見積もり、売却する場合はあなたのウォレットで署名します。"), `/${lang}/app`);
    }
    return reply(walletVerdict(lang, h.holdings), `/${lang}/app`);
  }

  if (!stock) return needStock();

  if (u.ask === "keys") {
    const lines: string[] = [];
    for (const v of stock.versions) {
      const groups = groupHolders((await keyHolders(v.mint).catch(() => null)) ?? {});
      if (!groups.length) continue;
      lines.push(`${shortIssuer(v.issuer)}: ${groups.map((g) => `${g.roles.map((r) => roleText(lang, r).toLowerCase()).join(", ")}: ${holderText(lang, g.holder)}`).join("; ")}.`);
    }
    return reply(lines.length ? lines.join(" ") : pick(lang, "Solana didn't answer just now.", "Solana no respondió ahora.", "A Solana não respondeu agora.", "Solanaから応答がありませんでした。"), `${page}#keys`);
  }

  if (u.ask === "changes") {
    const mints = new Set(stock.versions.map((v) => v.mint));
    const [changes, watch] = await Promise.all([readChanges({ since: new Date(now.getTime() - 30 * 86_400_000), mints, limit: 3 }), watchInfo()]);
    if (!changes.length) return reply(pick(lang,
      `No issuer has changed the rules of ${stock.name}'s tokens${watch.since ? " since Tadashi started watching them" : ""}.`,
      `Ningún emisor cambió las reglas de los tokens de ${stock.name}${watch.since ? " desde que Tadashi los vigila" : ""}.`,
      `Nenhum emissor mudou as regras dos tokens de ${stock.name}${watch.since ? " desde que o Tadashi começou a vigiá-los" : ""}.`,
      `${stock.name}のトークンのルールを変えた発行体はありません${watch.since ? "（Tadashiが監視を始めてから）" : ""}。`), page);
    return reply(changes.map((c) => `${c.symbol}: ${mintChangeText(lang, c)}.`).join(" "), page);
  }

  // check, cant-buy, issuer, price: all from the same check the page shows.
  const data = await getCheck(stock.ticker, amount, now).catch(() => null);
  if (!data) return reply(pick(lang, "Jupiter didn't answer just now. Try again in a minute.", "Jupiter no respondió ahora. Intenta en un minuto.", "A Jupiter não respondeu agora. Tente em um minuto.", "Jupiterから応答がありませんでした。1分後にもう一度お試しください。"), page);
  const s = data.summary;
  if (u.ask === "cant-buy") return reply(buyFact(lang, s), page);
  if (u.ask === "issuer") return reply(issuerFact(lang, s) ?? pick(lang, "I couldn't read the issuers' rules just now.", "No pude leer las reglas de los emisores ahora.", "Não consegui ler as regras dos emissores agora.", "発行体のルールを今は読み取れませんでした。"), page);
  if (u.ask === "price") return reply(priceFact(lang, s) ?? pick(lang, "I don't have a price for that amount right now.", "No tengo un precio para ese monto ahora.", "Não tenho um preço para esse valor agora.", "その金額の価格は今は取得できません。"), page);
  const opening = pick(lang, `Checking ${stock.name} at $${amount}. I read the rules on Solana and asked Jupiter for a price.`, `Reviso ${stock.name} con $${amount}. Leí las reglas en Solana y le pedí precio a Jupiter.`, `Verificando ${stock.name} com $${amount}. Li as regras na Solana e pedi preço à Jupiter.`, `${stock.name}を$${amount}で確認します。Solanaでルールを読み取り、Jupiterに価格を問い合わせました。`);
  return reply(`${opening}${lang === "ja" ? "" : " "}${verdictText(lang, s)}`, page);
}
