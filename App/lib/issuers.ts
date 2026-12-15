// "What do you actually own?": what each issuer's token is, in plain words, from the issuer's own documents.
// Every fact was read on the date below from the sources listed; a fact the documents don't state is not written.
// Not investment advice and not a ranking: the same five questions for each issuer.
import type { Lang } from "@/lib/i18n";

export const ISSUER_FACTS_READ = "2026-12-15";

type T = Record<Lang, string>;
export interface IssuerFacts {
  issuer: string;
  what: T;
  vote: T;
  dividends: T;
  exit: T;
  who: T;
  sources: { label: string; href: string }[];
}

export const ISSUER_FACTS: IssuerFacts[] = [
  {
    issuer: "xStocks",
    what: {
      en: "A tracker certificate (a debt security) that follows the share price, issued by Backed Assets (JE) Limited in Jersey. Backed 1:1 by the share, held by regulated custodians. You don't own the share itself.",
      es: "Un certificado de seguimiento (un título de deuda) que sigue el precio de la acción, emitido por Backed Assets (JE) Limited, en Jersey. Respaldado 1:1 por la acción, que guardan custodios regulados. No eres dueño de la acción en sí.",
      pt: "Um certificado de acompanhamento (um título de dívida) que segue o preço da ação, emitido pela Backed Assets (JE) Limited, em Jersey. Lastreado 1:1 pela ação, guardada por custodiantes regulados. Você não é dono da ação em si.",
    },
    vote: { en: "No vote.", es: "Sin voto.", pt: "Sem voto." },
    dividends: {
      en: "Reinvested automatically, net of withholding tax: your balance grows.",
      es: "Se reinvierten solos, netos de retenciones: tu saldo crece.",
      pt: "Reinvestidos automaticamente, líquidos de retenção: seu saldo cresce.",
    },
    exit: {
      en: "You sell it on the market. Redeeming with the issuer is only for verified (KYC) direct clients, from $5,000.",
      es: "Lo vendes en el mercado. Canjearlo con el emisor es solo para clientes directos verificados (KYC), desde $5,000.",
      pt: "Você vende no mercado. Resgatar com o emissor é só para clientes diretos verificados (KYC), a partir de $5,000.",
    },
    who: { en: "Not offered to US persons.", es: "No se ofrece a personas de EE. UU.", pt: "Não é oferecido a pessoas dos EUA." },
    sources: [
      { label: "xStocks · Product legal overview", href: "https://docs.xstocks.fi/docs/product-legal-overview" },
      { label: "xStocks · FAQ", href: "https://docs.xstocks.fi/docs/frequently-asked-questions" },
    ],
  },
  {
    issuer: "Ondo Finance",
    what: {
      en: "A structured note (a debt security) issued by Ondo Global Markets (BVI) Limited. Backed 1:1 plus a buffer, with Ankura Trust as independent security agent.",
      es: "Una nota estructurada (un título de deuda) emitida por Ondo Global Markets (BVI) Limited. Respaldada 1:1 más un colchón, con Ankura Trust como agente de garantías independiente.",
      pt: "Uma nota estruturada (um título de dívida) emitida pela Ondo Global Markets (BVI) Limited. Lastreada 1:1 mais uma margem, com a Ankura Trust como agente de garantias independente.",
    },
    vote: { en: "No vote.", es: "Sin voto.", pt: "Sem voto." },
    dividends: {
      en: "Reinvested automatically, net of withholding tax: each token comes to represent a bit more share.",
      es: "Se reinvierten solos, netos de retenciones: cada token pasa a representar un poco más de acción.",
      pt: "Reinvestidos automaticamente, líquidos de retenção: cada token passa a representar um pouco mais de ação.",
    },
    exit: {
      en: "You sell it on the market, or redeem it with Ondo for USDon or USDC from $1 after Ondo verifies you (KYC) and approves your wallet.",
      es: "Lo vendes en el mercado, o lo canjeas con Ondo por USDon o USDC desde $1, después de que Ondo te verifique (KYC) y apruebe tu wallet.",
      pt: "Você vende no mercado, ou resgata com a Ondo por USDon ou USDC a partir de $1, depois que a Ondo verificar você (KYC) e aprovar sua carteira.",
    },
    who: {
      en: "Not for US persons, Canada and other listed countries; in some places (EU, UK, Brazil…) only for qualified investors.",
      es: "No para personas de EE. UU., Canadá y otros países de su lista; en algunos lugares (UE, Reino Unido, Brasil…) solo inversores calificados.",
      pt: "Não para pessoas dos EUA, Canadá e outros países da lista; em alguns lugares (UE, Reino Unido, Brasil…) só para investidores qualificados.",
    },
    sources: [
      { label: "Ondo · Legal & regulatory", href: "https://docs.ondo.finance/ondo-stocks/legal-and-regulatory" },
      { label: "Ondo · Eligibility", href: "https://docs.ondo.finance/ondo-stocks/eligibility" },
      { label: "Ondo · Investing & redeeming", href: "https://docs.ondo.finance/ondo-stocks/investing-and-redeeming" },
    ],
  },
  {
    issuer: "Backpack Securities",
    what: {
      en: "A digital receipt for a proportional part of a pool of real shares, held in trust by Trek Nexus Markets Ltd (BVI). Backpack says each token converts one to one into the share.",
      es: "Un recibo digital de una parte proporcional de un fondo de acciones reales, que guarda en fideicomiso Trek Nexus Markets Ltd (BVI). Backpack dice que cada token se convierte uno a uno en la acción.",
      pt: "Um recibo digital de uma parte proporcional de um fundo de ações reais, guardado em fideicomisso pela Trek Nexus Markets Ltd (BVI). A Backpack diz que cada token se converte um para um na ação.",
    },
    vote: { en: "No vote for now.", es: "Sin voto por ahora.", pt: "Sem voto por enquanto." },
    dividends: {
      en: "Reinvested on the ex-dividend date: same number of tokens, each one worth a bit more share.",
      es: "Se reinvierten en la fecha ex-dividendo: los mismos tokens, cada uno vale un poco más de acción.",
      pt: "Reinvestidos na data ex-dividendo: os mesmos tokens, cada um vale um pouco mais de ação.",
    },
    exit: {
      en: "You sell it on the market, or deposit it in a verified (KYC) Backpack account, where it turns back into the share. From your own wallet you can't redeem directly with the issuer.",
      es: "Lo vendes en el mercado, o lo depositas en una cuenta de Backpack verificada (KYC), donde vuelve a ser la acción. Desde tu propia wallet no puedes canjearlo directo con el emisor.",
      pt: "Você vende no mercado, ou deposita numa conta Backpack verificada (KYC), onde ele volta a ser a ação. Da sua própria carteira você não pode resgatar direto com o emissor.",
    },
    who: { en: "Not for US persons.", es: "No para personas de EE. UU.", pt: "Não para pessoas dos EUA." },
    sources: [
      { label: "Backpack · Tokenized securities", href: "https://support.backpack.exchange/exchange/backpack-securities/tokenized-securities" },
      { label: "Backpack · Real ownership and legal framework", href: "https://support.backpack.exchange/backpack-securities/real-ownership-and-legal-framework" },
    ],
  },
  {
    issuer: "Securitize",
    what: {
      en: "A security entitlement to the share under US law, held in your name by Securitize Markets, LLC (a US broker-dealer). Backed 1:1, and the shares are not lent out.",
      es: "Un derecho sobre la acción según la ley de EE. UU., que Securitize Markets, LLC (un bróker de EE. UU.) guarda a tu nombre. Respaldado 1:1, y las acciones no se prestan.",
      pt: "Um direito sobre a ação pela lei dos EUA, guardado em seu nome pela Securitize Markets, LLC (uma corretora dos EUA). Lastreado 1:1, e as ações não são emprestadas.",
    },
    vote: {
      en: "Votes are passed to you when the share has them.",
      es: "El voto te llega cuando la acción lo tiene.",
      pt: "O voto chega a você quando a ação tem voto.",
    },
    dividends: {
      en: "Paid in stablecoin, net of taxes and fees.",
      es: "Se pagan en stablecoin, netos de impuestos y comisiones.",
      pt: "Pagos em stablecoin, líquidos de impostos e taxas.",
    },
    exit: {
      en: "Only approved (KYC) wallets can hold it. You sell on Securitize's platform or move it as registered shares to another broker ($30).",
      es: "Solo wallets aprobadas (KYC) pueden tenerlo. Vendes en la plataforma de Securitize o lo pasas como acciones registradas a otro bróker ($30).",
      pt: "Só carteiras aprovadas (KYC) podem ter. Você vende na plataforma da Securitize ou transfere como ações registradas para outra corretora ($30).",
    },
    who: {
      en: "For eligible investors in the US, the EU and other allowed places, after verification.",
      es: "Para inversores elegibles en EE. UU., la UE y otros lugares permitidos, después de verificarse.",
      pt: "Para investidores elegíveis nos EUA, na UE e em outros lugares permitidos, depois de verificação.",
    },
    sources: [
      { label: "Securitize · Disclosure library", href: "https://securitize.io/disclosure-library" },
      { label: "Securitize · Stocks FAQ", href: "https://stocks.securitize.io/faq" },
    ],
  },
];

export const issuerFacts = (issuer: string) => ISSUER_FACTS.find((f) => f.issuer === issuer) ?? null;
