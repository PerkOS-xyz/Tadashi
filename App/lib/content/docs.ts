// The long-form pages: How it works, Contact, Terms and the API page. Plain text in both languages, kept out of
// lib/i18n.ts because it is prose, not interface labels. `{fee}` is replaced with the buy fee the server is running
// with, and the API plans' prices and limits with the ones in lib/api/plans.ts.
import { formatCount, PLAN_IDS, PLANS } from "@/lib/api/plans";
import type { Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { JA_DOCS } from "@/lib/content/docs-ja";
import { PT_DOCS } from "@/lib/content/docs-pt";
import { SAMPLE_RECEIPT, TRY_IT, CODE_FIRST, CODE_CHECK, CODE_TOKENS, CODE_WALLET, CODE_CHANGES, CODE_WEBHOOK, CODE_USAGE, CODE_PAY, CODE_X402, CODE_ERROR, ASK_KEY, OPENAPI_URL, CONTACT_EMAIL } from "@/lib/content/doc-constants";
import { FREE_PAGES } from "@/lib/free-pages";
import { PRICE_USD } from "@/lib/x402/price";

export interface DocLink { href: string; label: string }
export interface DocItem { term: string; body: string; link?: DocLink }
export interface DocSection {
  id: string;
  title: string;
  body?: string[];
  /** Named things, shown as cards: the three facts, the issuer's powers, the ways to reach us. */
  items?: DocItem[];
  list?: string[];
  /** A quoted example, in the app's own words. */
  quote?: string;
  /** A command or an answer, shown as code. The same in every language. */
  code?: string;
  note?: string;
  link?: DocLink;
}
export interface Doc {
  metaTitle: string;
  metaDesc: string;
  kicker: string;
  title: string;
  lead: string;
  updated?: string;
  /** The button under the lead. */
  cta?: DocLink;
  sections: DocSection[];
}

export const DOC_SLUGS = ["how", "contact", "terms", "developers"] as const;
export type DocSlug = (typeof DOC_SLUGS)[number];

export { CONTACT_EMAIL };
export const X_HANDLE = "PerkOS_Tadashi";
export const ISSUES_URL = "https://github.com/PerkOS-xyz/Tadashi/issues";
/** A real receipt anchored on Solana mainnet (NVDA, $500, 14 Dec 2026). */

const how: Record<"en" | "es", Doc> = {
  en: {
    metaTitle: "How it works · Tadashi",
    metaDesc: "What Tadashi checks on a tokenized stock on Solana before you buy it: who can buy it, what the issuer can do to it, and how far its price is from the estimated close.",
    kicker: "How it works",
    title: "The check, explained without jargon",
    lead: "Tadashi is the check you run on a tokenized stock on Solana before you buy it. It takes seconds, it is free and it doesn't ask for your wallet.",
    cta: { href: TRY_IT, label: "Try it with Nvidia" },
    sections: [
      {
        id: "token",
        title: "What a tokenized stock is",
        body: [
          "A tokenized stock is a token on Solana that follows the price of a US stock, such as Nvidia or Tesla. A company, called the issuer, creates the token and writes its rules.",
          "The same stock can exist as several tokens, one per issuer. Nvidia, for example, has tokens from xStocks, Ondo, Backpack and Securitize. They follow the same stock, but they are different tokens with different rules.",
          "A token is not the share itself. What it gives you depends on each issuer's own terms, so read them before you buy.",
        ],
      },
      {
        id: "check",
        title: "What a check tells you",
        body: ["You pick a stock and an amount in dollars. Tadashi answers with one sentence and three facts."],
        quote: "You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet.",
        items: [
          { term: "Can you buy it?", body: "Which tokens a normal wallet can buy right now, and why not the others. Tadashi reads each token's rules on Solana and asks Jupiter for a real quote for your amount." },
          { term: "What can the issuer do?", body: "Some issuers can freeze your tokens, move them out of your wallet or pause all transfers. These powers are written in the token itself, and Tadashi reads them from there." },
          { term: "How much more are you paying?", body: "The full price for your amount, fees included, compared with the estimated last close of the stock. You see it as a percentage and in dollars." },
        ],
        link: { href: TRY_IT, label: "See the check for Nvidia at $500" },
      },
      {
        id: "blocked",
        title: "Why a token can't be bought",
        body: ["When a normal wallet can't buy a token, Tadashi says which of these three reasons applies."],
        items: [
          { term: "Issuer-approved wallets only", body: "The token only lets wallets the issuer has approved hold it. A normal purchase would fail." },
          { term: "Transfers paused", body: "The issuer has paused every transfer of the token." },
          { term: "No route right now", body: "Jupiter finds no way to swap into this token for your amount at this moment." },
        ],
        note: "Two answers are not facts about the token. \"We couldn't get a quote\" means Jupiter didn't answer in time, and \"rules not read\" means no Solana node answered. Tadashi shows them apart, with a Try again button, and never counts them as \"can be bought\" or \"can't be bought\".",
      },
      {
        id: "powers",
        title: "What the issuer's powers mean",
        items: [
          { term: "Freeze your tokens", body: "The issuer can block your tokens. They stay in your wallet, but you can't send or sell them until the issuer unfreezes them." },
          { term: "Move them out of your wallet", body: "The issuer can take the tokens out of your wallet without your signature." },
          { term: "Pause transfers", body: "The issuer can stop all transfers of the token, for every holder at once." },
        ],
        note: "Tadashi tells you whether a power exists, not whether the issuer will use it. It doesn't judge these powers. It shows them so you know before you buy.",
      },
      {
        id: "close",
        title: "What \"estimated close\" means",
        body: [
          "The US stock market closes at 4:00 pm New York time. Tokens keep trading after that, at night and on weekends, so their price can drift away from the stock.",
          "Tadashi measures the close from the tokens themselves: it takes the price of the most-traded tokens of that stock at 4:00 pm and uses the middle value. In our tests it landed within about 1% of the official close.",
          "It is an estimate, not an official stock quote, and the app says so next to the number.",
        ],
      },
      {
        id: "flags",
        title: "When a token says \"Check before buying\"",
        body: [
          "Before showing a token, Tadashi runs its own checks on the data. Do the tokens of the same stock agree with each other? Does the live quote match the listed price? Is there enough liquidity for your amount? While the market is open, is the token near the close?",
          "A token that fails one of them is marked \"Check before buying\", with the reason next to it.",
        ],
      },
      {
        id: "receipt",
        title: "The receipt",
        body: [
          "Any check can be sealed in a receipt. The receipt keeps exactly what Tadashi showed, and when. Its fingerprint, a short code computed from the text, is written on Solana. If anyone changed the receipt later, even Tadashi, the fingerprint would no longer match.",
          "Anyone with the link can press \"Verify in your browser\". Their browser computes the fingerprint again and reads the same one from Solana, without going through Tadashi.",
          "A receipt records the result. It doesn't guarantee that the sources were right, and its fingerprint can't be deleted from Solana.",
        ],
        link: { href: SAMPLE_RECEIPT, label: "Open a real receipt" },
      },
      {
        id: "wallet",
        title: "Check what you already hold",
        body: [
          "In My dashboard you can connect your wallet or paste any wallet address. Tadashi lists the stock tokens in it and tells you, for each one, what its issuer can do.",
          "Pasting an address connects nothing and signs nothing: what a wallet holds is public on Solana.",
        ],
        link: { href: "/app", label: "Go to My dashboard" },
      },
      {
        id: "buy",
        title: "Buying is optional",
        body: [
          "If you decide to buy, you can do it from the same page. The swap runs on Jupiter and your own wallet signs it. Tadashi never holds your money or your keys.",
          "Buys made through Tadashi carry a {fee} fee. It is already included in the price you see before you sign.",
          "Buying inside the app isn't available to US persons, or in the UK, Canada or Australia. The check, the receipt and the dashboard work everywhere.",
        ],
      },
      {
        id: "limits",
        title: "What Tadashi doesn't do",
        list: [
          "It doesn't give financial advice and doesn't tell you which token to buy.",
          "It doesn't hold your money, your tokens or your keys.",
          "It doesn't issue tokens and isn't part of any issuer.",
          "It doesn't guarantee a price: quotes change every second, and the one that counts is the one your wallet shows when you sign.",
        ],
      },
      {
        id: "data",
        title: "Where the data comes from",
        items: [
          { term: "CoinGecko", body: "Which tokens exist, their listed prices and their price history." },
          { term: "Jupiter", body: "Live quotes for your amount, and the swap if you buy." },
          { term: "Solana", body: "Each token's rules, what a wallet holds, and the receipts." },
        ],
      },
      {
        id: "cost",
        title: "What it costs",
        body: [
          "The check, the receipt and the dashboard are free.",
          "Tadashi earns from the {fee} fee on buys made through the app, and from an API for wallets, bots and apps that want to run these checks inside their own product.",
        ],
        link: { href: "/contact", label: "Ask about the API" },
      },
    ],
  },
  es: {
    metaTitle: "Cómo funciona · Tadashi",
    metaDesc: "Qué revisa Tadashi en una acción tokenizada en Solana antes de que la compres: quién puede comprarla, qué puede hacerle el emisor y qué tan lejos está su precio del cierre estimado.",
    kicker: "Cómo funciona",
    title: "La revisión, explicada sin jerga",
    lead: "Tadashi es la revisión que haces a una acción tokenizada en Solana antes de comprarla. Toma segundos, es gratis y no te pide tu wallet.",
    cta: { href: TRY_IT, label: "Pruébala con Nvidia" },
    sections: [
      {
        id: "token",
        title: "Qué es una acción tokenizada",
        body: [
          "Una acción tokenizada es un token en Solana que sigue el precio de una acción de Estados Unidos, como Nvidia o Tesla. Una empresa, llamada emisor, crea el token y escribe sus reglas.",
          "La misma acción puede existir como varios tokens, uno por emisor. Nvidia, por ejemplo, tiene tokens de xStocks, Ondo, Backpack y Securitize. Siguen la misma acción, pero son tokens distintos con reglas distintas.",
          "Un token no es la acción misma. Lo que te da depende de los términos de cada emisor, así que léelos antes de comprar.",
        ],
      },
      {
        id: "check",
        title: "Qué te dice una revisión",
        body: ["Eliges una acción y un monto en dólares. Tadashi responde con una frase y tres datos."],
        quote: "Puedes comprar 3 de los 4 tokens de Nvidia con una wallet normal. En 2 de ellos, el emisor puede sacarlos de tu wallet.",
        items: [
          { term: "¿Se puede comprar?", body: "Qué tokens puede comprar una wallet normal ahora mismo, y por qué los otros no. Tadashi lee las reglas de cada token en Solana y le pide a Jupiter una cotización real para tu monto." },
          { term: "¿Qué puede hacer el emisor?", body: "Algunos emisores pueden congelar tus tokens, sacarlos de tu wallet o pausar todas las transferencias. Esos poderes están escritos en el propio token, y Tadashi los lee de ahí." },
          { term: "¿Cuánto pagas de más?", body: "El precio completo para tu monto, con comisiones, comparado con el último cierre estimado de la acción. Lo ves en porcentaje y en dólares." },
        ],
        link: { href: TRY_IT, label: "Ver la revisión de Nvidia con $500" },
      },
      {
        id: "blocked",
        title: "Por qué un token no se puede comprar",
        body: ["Cuando una wallet normal no puede comprar un token, Tadashi dice cuál de estas tres razones aplica."],
        items: [
          { term: "Solo wallets aprobadas por el emisor", body: "El token solo deja que lo tengan wallets que el emisor ya aprobó. Una compra normal fallaría." },
          { term: "Transferencias pausadas", body: "El emisor pausó todas las transferencias del token." },
          { term: "Sin ruta por ahora", body: "Jupiter no encuentra cómo cambiar a este token con tu monto en este momento." },
        ],
        note: "Hay dos respuestas que no son datos del token. \"No pudimos cotizar\" quiere decir que Jupiter no respondió a tiempo, y \"reglas no leídas\" quiere decir que ningún nodo de Solana respondió. Tadashi las muestra aparte, con un botón Reintentar, y nunca las cuenta como \"se puede comprar\" ni como \"no se puede comprar\".",
      },
      {
        id: "powers",
        title: "Qué significan los poderes del emisor",
        items: [
          { term: "Congelar tus tokens", body: "El emisor puede bloquear tus tokens. Siguen en tu wallet, pero no puedes enviarlos ni venderlos hasta que el emisor los descongele." },
          { term: "Sacarlos de tu wallet", body: "El emisor puede sacar los tokens de tu wallet sin tu firma." },
          { term: "Pausar las transferencias", body: "El emisor puede detener todas las transferencias del token, para todos los que lo tienen a la vez." },
        ],
        note: "Tadashi te dice si un poder existe, no si el emisor lo va a usar. No juzga esos poderes. Los muestra para que los conozcas antes de comprar.",
      },
      {
        id: "close",
        title: "Qué significa \"cierre estimado\"",
        body: [
          "La bolsa de Estados Unidos cierra a las 4:00 pm, hora de Nueva York. Los tokens siguen operando después, de noche y los fines de semana, así que su precio puede alejarse del de la acción.",
          "Tadashi mide el cierre con los propios tokens: toma el precio de los tokens más operados de esa acción a las 4:00 pm y usa el valor del medio. En nuestras pruebas quedó a cerca de 1% del cierre oficial.",
          "Es una estimación, no una cotización oficial de la acción, y la app lo dice junto al número.",
        ],
      },
      {
        id: "flags",
        title: "Cuando un token dice \"Revisa antes de comprar\"",
        body: [
          "Antes de mostrar un token, Tadashi revisa los datos por su cuenta. ¿Los tokens de la misma acción coinciden entre sí? ¿La cotización en vivo coincide con el precio listado? ¿Hay liquidez suficiente para tu monto? Con la bolsa abierta, ¿el token está cerca del cierre?",
          "Un token que falla una de esas pruebas queda marcado con \"Revisa antes de comprar\" y con la razón al lado.",
        ],
      },
      {
        id: "receipt",
        title: "El recibo",
        body: [
          "Cualquier revisión se puede sellar en un recibo. El recibo guarda exactamente lo que Tadashi mostró, y cuándo. Su huella, un código corto calculado a partir del texto, queda escrita en Solana. Si alguien cambiara el recibo después, incluso Tadashi, la huella ya no coincidiría.",
          "Cualquiera que tenga el enlace puede presionar \"Verificar en tu navegador\". Su navegador calcula la huella otra vez y lee la misma en Solana, sin pasar por Tadashi.",
          "Un recibo registra el resultado. No garantiza que las fuentes tuvieran razón, y su huella no se puede borrar de Solana.",
        ],
        link: { href: SAMPLE_RECEIPT, label: "Abrir un recibo real" },
      },
      {
        id: "wallet",
        title: "Revisa lo que ya tienes",
        body: [
          "En Mi panel puedes conectar tu wallet o pegar la dirección de cualquier wallet. Tadashi lista los tokens de acciones que tiene y te dice, para cada uno, qué puede hacer su emisor.",
          "Pegar una dirección no conecta ni firma nada: lo que tiene una wallet es público en Solana.",
        ],
        link: { href: "/app", label: "Ir a Mi panel" },
      },
      {
        id: "buy",
        title: "Comprar es opcional",
        body: [
          "Si decides comprar, puedes hacerlo desde la misma página. El cambio se hace en Jupiter y lo firma tu propia wallet. Tadashi nunca tiene tu dinero ni tus claves.",
          "Las compras hechas con Tadashi llevan una comisión de {fee}. Ya está incluida en el precio que ves antes de firmar.",
          "Comprar dentro de la app no está disponible para personas de EE. UU., ni en Reino Unido, Canadá o Australia. La revisión, el recibo y el panel funcionan en todas partes.",
        ],
      },
      {
        id: "limits",
        title: "Lo que Tadashi no hace",
        list: [
          "No da asesoría financiera ni te dice qué token comprar.",
          "No tiene tu dinero, tus tokens ni tus claves.",
          "No emite tokens ni es parte de ningún emisor.",
          "No garantiza un precio: las cotizaciones cambian cada segundo, y la que cuenta es la que muestra tu wallet cuando firmas.",
        ],
      },
      {
        id: "data",
        title: "De dónde salen los datos",
        items: [
          { term: "CoinGecko", body: "Qué tokens existen, sus precios listados y su historia de precios." },
          { term: "Jupiter", body: "Cotizaciones en vivo para tu monto, y el cambio si compras." },
          { term: "Solana", body: "Las reglas de cada token, lo que tiene una wallet y los recibos." },
        ],
      },
      {
        id: "cost",
        title: "Cuánto cuesta",
        body: [
          "La revisión, el recibo y el panel son gratis.",
          "Tadashi gana con la comisión de {fee} en las compras hechas con la app, y con una API para wallets, bots y apps que quieren hacer estas revisiones dentro de su propio producto.",
        ],
        link: { href: "/contact", label: "Preguntar por la API" },
      },
    ],
  },
};

const contact: Record<"en" | "es", Doc> = {
  en: {
    metaTitle: "Contact · Tadashi",
    metaDesc: "How to reach the team behind Tadashi: questions, a number that looks wrong, or the API.",
    kicker: "Contact",
    title: "Write to us",
    lead: "A question, a number that looks wrong, or interest in the API. We read everything, in English and in Spanish.",
    sections: [
      {
        id: "reach",
        title: "Where to reach us",
        items: [
          { term: "Email", body: "For anything, including the API.", link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL } },
          { term: "X", body: "Short questions and news about the product.", link: { href: `https://x.com/${X_HANDLE}`, label: `@${X_HANDLE}` } },
          { term: "GitHub", body: "Bugs and ideas about the code, which is open.", link: { href: ISSUES_URL, label: "Open an issue" } },
        ],
      },
      {
        id: "wrong",
        title: "If a number looks wrong",
        body: [
          "Send us the link of the page, or better, seal the check and send the link of the receipt. A receipt keeps exactly what Tadashi showed, and when, so we can see the same thing you saw.",
          "Tell us what you expected to see and where you saw it.",
        ],
      },
      {
        id: "api",
        title: "The API",
        body: ["The same check can run inside your wallet, bot or app. Tell us what you are building and roughly how many checks a day you need."],
        link: { href: "/developers", label: "See the API and its plans" },
      },
      {
        id: "cant",
        title: "What we can't help with",
        list: [
          "We can't tell you what to buy or sell.",
          "We can't recover, freeze or move tokens: Tadashi never has access to your wallet.",
          "For a problem with a token itself, write to its issuer.",
        ],
      },
      {
        id: "who",
        title: "Who is behind Tadashi",
        body: ["Tadashi is built by PerkOS LLC, a company in the United States."],
        link: { href: "/terms", label: "Read the terms of use" },
      },
    ],
  },
  es: {
    metaTitle: "Contacto · Tadashi",
    metaDesc: "Cómo escribirle al equipo de Tadashi: preguntas, un número que se ve mal o la API.",
    kicker: "Contacto",
    title: "Escríbenos",
    lead: "Una pregunta, un número que se ve mal o interés en la API. Leemos todo, en español y en inglés.",
    sections: [
      {
        id: "reach",
        title: "Dónde escribirnos",
        items: [
          { term: "Correo", body: "Para cualquier cosa, incluida la API.", link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL } },
          { term: "X", body: "Preguntas cortas y novedades del producto.", link: { href: `https://x.com/${X_HANDLE}`, label: `@${X_HANDLE}` } },
          { term: "GitHub", body: "Errores e ideas sobre el código, que es abierto.", link: { href: ISSUES_URL, label: "Abrir un reporte" } },
        ],
      },
      {
        id: "wrong",
        title: "Si un número se ve mal",
        body: [
          "Mándanos el enlace de la página o, mejor, sella la revisión y mándanos el enlace del recibo. Un recibo guarda exactamente lo que Tadashi mostró, y cuándo, así vemos lo mismo que viste tú.",
          "Cuéntanos qué esperabas ver y dónde lo viste.",
        ],
      },
      {
        id: "api",
        title: "La API",
        body: ["La misma revisión puede correr dentro de tu wallet, bot o app. Cuéntanos qué estás construyendo y más o menos cuántas revisiones al día necesitas."],
        link: { href: "/developers", label: "Ver la API y sus planes" },
      },
      {
        id: "cant",
        title: "En qué no podemos ayudar",
        list: [
          "No podemos decirte qué comprar ni qué vender.",
          "No podemos recuperar, congelar ni mover tokens: Tadashi nunca tiene acceso a tu wallet.",
          "Si el problema es con un token, escríbele a su emisor.",
        ],
      },
      {
        id: "who",
        title: "Quién está detrás de Tadashi",
        body: ["Tadashi es un producto de PerkOS LLC, una empresa de Estados Unidos."],
        link: { href: "/terms", label: "Leer los términos de uso" },
      },
    ],
  },
};

const terms: Record<"en" | "es", Doc> = {
  en: {
    metaTitle: "Terms of use · Tadashi",
    metaDesc: "The terms for using Tadashi: what it is, what it isn't, how buying works, what a receipt makes public and what data is kept.",
    kicker: "Terms of use",
    title: "Terms of use",
    lead: "The rules for using Tadashi, in plain words. By using tadashi.app you accept them. If you don't agree, please don't use it.",
    updated: "Last updated: 15 December 2026",
    sections: [
      {
        id: "short",
        title: "The short version",
        list: [
          "Tadashi shows facts about tokenized stocks. It isn't financial advice.",
          "The data comes from other services and can be late or wrong. You decide, and the decision is yours.",
          "Tadashi never holds your money, your tokens or your keys.",
          "Buying is optional, carries a {fee} fee and isn't available to US persons, or in the UK, Canada or Australia.",
          "A receipt is public and its fingerprint stays on Solana for good.",
        ],
      },
      {
        id: "who",
        title: "Who we are",
        body: ["Tadashi is a product of PerkOS LLC, a company in the United States. In these terms, \"Tadashi\" and \"we\" mean PerkOS LLC, and \"the app\" means tadashi.app and its API."],
      },
      {
        id: "service",
        title: "What Tadashi is",
        body: [
          "Tadashi is an information tool. It reads public data about tokenized stocks on Solana and shows it in plain words: which tokens a normal wallet can buy, what each issuer can do with its token, and how the price compares with the estimated close.",
          "You must be an adult where you live to use the app.",
        ],
      },
      {
        id: "advice",
        title: "Not financial advice",
        body: [
          "Nothing in the app is financial, investment, legal or tax advice. Tadashi doesn't recommend any token, issuer or trade.",
          "Tokenized stocks can lose value, and their issuers can freeze them, move them or pause them. You make your own decisions and you are responsible for them.",
        ],
      },
      {
        id: "data",
        title: "The data",
        body: [
          "The data comes from other services: CoinGecko, Jupiter and Solana nodes. It can be late, incomplete or wrong, and those services can stop answering.",
          "The \"estimated close\" is Tadashi's own estimate, not an official stock quote. Quotes change every second. An issuer can change a token's rules after you check it.",
          "The app is offered as it is, without warranties of any kind.",
        ],
      },
      {
        id: "issuers",
        title: "Tokens and issuers",
        body: [
          "Tadashi doesn't issue tokens and isn't part of, or endorsed by, any issuer, Jupiter, CoinGecko or Solana. Their names belong to them.",
          "What a token gives you depends on its issuer's terms. Read them before you buy.",
        ],
      },
      {
        id: "buying",
        title: "Buying through the app",
        body: [
          "Buying is optional. The swap is executed by Jupiter and signed by your own wallet. Tadashi prepares the transaction and never holds your money or your keys.",
          "Buys made through Tadashi carry a {fee} fee, included in the price shown before you sign. The Solana network also charges its own small fee.",
          "A transaction on Solana is final. Tadashi can't cancel it, reverse it or refund it.",
          "Buying inside the app isn't available to US persons, or to people in the United Kingdom, Canada or Australia. Before buying you declare that you are not a US resident. You must not use a VPN or any other means to get around this, and you are responsible for following the laws of the place where you live.",
        ],
      },
      {
        id: "receipts",
        title: "Receipts",
        body: [
          "A receipt is public: anyone with its link can open it. It shows the check and, if it includes a buy, the wallet address and the transaction of that buy.",
          "The fingerprint of each receipt is written on Solana and can't be deleted, by you or by us.",
          "A receipt records what Tadashi showed at that moment. It isn't a guarantee that the data was right.",
        ],
      },
      {
        id: "wallet",
        title: "Your wallet",
        body: [
          "Connecting a wallet is optional. The connection is provided by Dynamic, a separate service with its own terms. Tadashi can't sign anything for you: every transaction needs your approval in your wallet.",
          "What a wallet holds is public on Solana. When you paste an address, Tadashi reads that public data and doesn't keep the address.",
          "You are responsible for your wallet and your keys. Never share your secret phrase; Tadashi will never ask for it.",
        ],
      },
      {
        id: "privacy",
        title: "Privacy",
        body: [
          "There are no accounts and no advertising trackers. The app saves your language in a cookie and a few preferences in your browser.",
          "We count visits and steps, such as \"a check was sealed\", as daily totals. Those counts hold no cookies, no network addresses and no wallet addresses.",
          "To stop abuse, the server uses your network address to limit the number of requests. It keeps only a code made from it, for a day at most. If many pages are opened from your connection and you press Continue, a cookie with a random number remembers it for a day. Vercel, which hosts the app, may check in your browser that a person pressed it, and remembers that for an hour. The companies that host the app and connect wallets receive the technical data any website receives, such as your network address.",
          "What we keep is what you choose to create: your receipts and, if you take a free API key, the wallet address it belongs to and how many calls it makes.",
        ],
      },
      {
        id: "use",
        title: "Fair use",
        list: [
          "Don't overload the app or try to break it.",
          "Don't present Tadashi's results as advice or as a guarantee.",
          "For automated use, ask us for access to the API. We may limit or block traffic that harms the service.",
        ],
      },
      {
        id: "api",
        title: "The API",
        body: [
          "The API needs a key. A key is for one customer: don't share it, publish it or resell it. Each plan has a limit of calls, and we may switch off a key that is used to get around the limits or to harm the service.",
          "Paid plans are paid in USDC on Solana, for 30 days at a time, and don't renew by themselves. A payment on Solana can't be reversed.",
          "Everything these terms say about the data, about advice and about liability applies to the API too.",
        ],
        link: { href: "/developers", label: "The API and its plans" },
      },
      {
        id: "code",
        title: "The code",
        body: ["Tadashi's code is open under the MIT license, on GitHub. The name Tadashi and its seal belong to PerkOS LLC."],
        link: { href: "https://github.com/PerkOS-xyz/Tadashi", label: "See the code on GitHub" },
      },
      {
        id: "liability",
        title: "Liability",
        body: ["As far as the law allows, PerkOS LLC is not liable for losses that come from using the app. That includes trading losses, late or wrong data, and anything done by issuers, Jupiter, wallets or the Solana network."],
      },
      {
        id: "changes",
        title: "Changes",
        body: ["We may change the app or these terms. The date at the top says when the terms last changed. If you keep using the app after a change, you accept the new terms."],
      },
      {
        id: "contact",
        title: "Contact",
        body: ["Questions about these terms:"],
        link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL },
      },
    ],
  },
  es: {
    metaTitle: "Términos de uso · Tadashi",
    metaDesc: "Los términos para usar Tadashi: qué es, qué no es, cómo funciona la compra, qué hace público un recibo y qué datos se guardan.",
    kicker: "Términos de uso",
    title: "Términos de uso",
    lead: "Las reglas para usar Tadashi, en palabras simples. Al usar tadashi.app las aceptas. Si no estás de acuerdo, por favor no la uses.",
    updated: "Última actualización: 15 de diciembre de 2026",
    sections: [
      {
        id: "short",
        title: "La versión corta",
        list: [
          "Tadashi muestra datos sobre acciones tokenizadas. No es asesoría financiera.",
          "Los datos vienen de otros servicios y pueden llegar tarde o estar mal. Tú decides, y la decisión es tuya.",
          "Tadashi nunca tiene tu dinero, tus tokens ni tus claves.",
          "Comprar es opcional, lleva una comisión de {fee} y no está disponible para personas de EE. UU., ni en Reino Unido, Canadá o Australia.",
          "Un recibo es público y su huella queda en Solana para siempre.",
        ],
      },
      {
        id: "who",
        title: "Quiénes somos",
        body: ["Tadashi es un producto de PerkOS LLC, una empresa de Estados Unidos. En estos términos, \"Tadashi\" y \"nosotros\" quieren decir PerkOS LLC, y \"la app\" quiere decir tadashi.app y su API."],
      },
      {
        id: "service",
        title: "Qué es Tadashi",
        body: [
          "Tadashi es una herramienta de información. Lee datos públicos sobre acciones tokenizadas en Solana y los muestra en palabras simples: qué tokens puede comprar una wallet normal, qué puede hacer cada emisor con su token y cómo se compara el precio con el cierre estimado.",
          "Para usar la app debes ser mayor de edad en el lugar donde vives.",
        ],
      },
      {
        id: "advice",
        title: "No es asesoría financiera",
        body: [
          "Nada en la app es asesoría financiera, de inversión, legal ni de impuestos. Tadashi no recomienda ningún token, emisor ni operación.",
          "Las acciones tokenizadas pueden perder valor, y sus emisores pueden congelarlas, moverlas o pausarlas. Tú tomas tus decisiones y eres responsable de ellas.",
        ],
      },
      {
        id: "data",
        title: "Los datos",
        body: [
          "Los datos vienen de otros servicios: CoinGecko, Jupiter y nodos de Solana. Pueden llegar tarde, estar incompletos o estar mal, y esos servicios pueden dejar de responder.",
          "El \"cierre estimado\" es una estimación propia de Tadashi, no una cotización oficial de la acción. Las cotizaciones cambian cada segundo. Un emisor puede cambiar las reglas de un token después de que lo revises.",
          "La app se ofrece tal como está, sin garantías de ningún tipo.",
        ],
      },
      {
        id: "issuers",
        title: "Tokens y emisores",
        body: [
          "Tadashi no emite tokens y no es parte de ningún emisor, de Jupiter, de CoinGecko ni de Solana, ni cuenta con su respaldo. Sus nombres les pertenecen a ellos.",
          "Lo que te da un token depende de los términos de su emisor. Léelos antes de comprar.",
        ],
      },
      {
        id: "buying",
        title: "Comprar desde la app",
        body: [
          "Comprar es opcional. El cambio lo ejecuta Jupiter y lo firma tu propia wallet. Tadashi prepara la transacción y nunca tiene tu dinero ni tus claves.",
          "Las compras hechas con Tadashi llevan una comisión de {fee}, incluida en el precio que ves antes de firmar. La red de Solana cobra además su propia comisión, que es pequeña.",
          "Una transacción en Solana es definitiva. Tadashi no puede cancelarla, revertirla ni reembolsarla.",
          "Comprar dentro de la app no está disponible para personas de EE. UU., ni para quienes están en Reino Unido, Canadá o Australia. Antes de comprar declaras que no eres residente de EE. UU. No debes usar una VPN ni ningún otro medio para saltarte esta restricción, y eres responsable de cumplir las leyes del lugar donde vives.",
        ],
      },
      {
        id: "receipts",
        title: "Recibos",
        body: [
          "Un recibo es público: cualquiera que tenga su enlace puede abrirlo. Muestra la revisión y, si incluye una compra, la dirección de la wallet y la transacción de esa compra.",
          "La huella de cada recibo queda escrita en Solana y no se puede borrar, ni por ti ni por nosotros.",
          "Un recibo registra lo que Tadashi mostró en ese momento. No es una garantía de que los datos fueran correctos.",
        ],
      },
      {
        id: "wallet",
        title: "Tu wallet",
        body: [
          "Conectar una wallet es opcional. La conexión la da Dynamic, un servicio aparte con sus propios términos. Tadashi no puede firmar nada por ti: cada transacción necesita tu aprobación en tu wallet.",
          "Lo que tiene una wallet es público en Solana. Cuando pegas una dirección, Tadashi lee esos datos públicos y no guarda la dirección.",
          "Eres responsable de tu wallet y de tus claves. Nunca compartas tu frase secreta; Tadashi nunca te la va a pedir.",
        ],
      },
      {
        id: "privacy",
        title: "Privacidad",
        body: [
          "No hay cuentas ni rastreadores de publicidad. La app guarda tu idioma en una cookie y unas pocas preferencias en tu navegador.",
          "Contamos visitas y pasos, como \"se selló una revisión\", en totales por día. Esos conteos no llevan cookies, direcciones de red ni direcciones de wallet.",
          "Para frenar abusos, el servidor usa tu dirección de red para limitar la cantidad de pedidos. Solo guarda un código hecho a partir de ella, un día como máximo. Si se abren muchas páginas desde tu conexión y tocas Continuar, una cookie con un número al azar lo recuerda por un día. Vercel, que aloja la app, puede comprobar en tu navegador que lo tocó una persona, y lo recuerda por una hora. Las empresas que alojan la app y conectan las wallets reciben los datos técnicos que recibe cualquier sitio web, como tu dirección de red.",
          "Lo que guardamos es lo que tú decides crear: tus recibos y, si obtienes una clave gratis de la API, la dirección de la wallet a la que pertenece y cuántas llamadas hace.",
        ],
      },
      {
        id: "use",
        title: "Uso justo",
        list: [
          "No sobrecargues la app ni intentes romperla.",
          "No presentes los resultados de Tadashi como asesoría ni como garantía.",
          "Para uso automático, pídenos acceso a la API. Podemos limitar o bloquear el tráfico que dañe el servicio.",
        ],
      },
      {
        id: "api",
        title: "La API",
        body: [
          "La API necesita una clave. Una clave es para un solo cliente: no la compartas, no la publiques ni la revendas. Cada plan tiene un límite de llamadas, y podemos apagar una clave que se use para saltarse los límites o para dañar el servicio.",
          "Los planes de pago se pagan en USDC en Solana, por 30 días cada vez, y no se renuevan solos. Un pago en Solana no se puede revertir.",
          "Todo lo que estos términos dicen sobre los datos, la asesoría y la responsabilidad vale también para la API.",
        ],
        link: { href: "/developers", label: "La API y sus planes" },
      },
      {
        id: "code",
        title: "El código",
        body: ["El código de Tadashi es abierto, con licencia MIT, en GitHub. El nombre Tadashi y su sello pertenecen a PerkOS LLC."],
        link: { href: "https://github.com/PerkOS-xyz/Tadashi", label: "Ver el código en GitHub" },
      },
      {
        id: "liability",
        title: "Responsabilidad",
        body: ["Hasta donde la ley lo permite, PerkOS LLC no responde por las pérdidas que vengan de usar la app. Eso incluye pérdidas al operar, datos tardíos o incorrectos, y cualquier cosa que hagan los emisores, Jupiter, las wallets o la red de Solana."],
      },
      {
        id: "changes",
        title: "Cambios",
        body: ["Podemos cambiar la app o estos términos. La fecha de arriba dice cuándo cambiaron por última vez. Si sigues usando la app después de un cambio, aceptas los términos nuevos."],
      },
      {
        id: "contact",
        title: "Contacto",
        body: ["Preguntas sobre estos términos:"],
        link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL },
      },
    ],
  },
};

/** A real answer of 14 Dec 2026, shortened: two of Nvidia's four tokens. */

const developers: Record<"en" | "es", Doc> = {
  en: {
    metaTitle: "API · Tadashi",
    metaDesc: "The check Tadashi runs on a tokenized stock on Solana, as data for your wallet, bot or app: can a normal wallet buy it, what the issuer can do, and the price against the estimated close.",
    kicker: "API",
    title: "The check, inside your own product",
    lead: "The check tadashi.app runs on a tokenized stock, as data: can a normal wallet buy this token, what can its issuer do to it, and how far is its price from the estimated close. For wallets, bots, trackers and apps that show stock tokens on Solana.",
    cta: { href: "/developers#key", label: "Get a free key" },
    sections: [
      {
        id: "what",
        title: "What one call answers",
        body: ["Someone about to buy a tokenized stock has three questions. One call answers them for every token of a stock, with the numbers and with sentences ready to show."],
        items: [
          { term: "Can a normal wallet buy it?", body: "Some tokens only work in wallets their issuer approved, and a purchase from any other wallet fails. Others have transfers paused. The API says which ones can be bought right now and why the others can't." },
          { term: "What can the issuer do?", body: "Freeze the tokens, pause transfers, or move them out of a wallet. Tadashi reads it from the token's own rules on Solana." },
          { term: "What does it cost for this amount?", body: "A real quote for the dollars you pass, per share, set against the estimated close of the stock." },
        ],
        note: "Tadashi covers {stocks} stocks and {tokens} tokens today. The API lists them.",
      },
      {
        id: "start",
        title: "Your first call",
        body: ["Send your key in the Authorization header. Call the API from your server, never from a browser or from an app's own code: whoever sees the key can use it."],
        code: CODE_FIRST,
        note: "Answers are JSON. Times are ISO 8601 in UTC. Money is in US dollars.",
      },
      {
        id: "check",
        title: "Check a stock",
        body: ["GET /api/v1/check takes a stock and an amount. It returns every token of that stock: whether it can be bought, what its issuer can do, a quote for that amount, and the answer in words."],
        list: [
          "ticker (required): the stock, for example NVDA or TSLA.",
          "amount: US dollars to buy with, from 2 to 100,000. Default 500. The price depends on it, because a bigger buy moves the price more.",
          "lang: en, es, pt or ja, the language of the sentences in answer. Default en.",
        ],
        code: CODE_CHECK,
        note: "A check for the same stock and amount is reused for up to 30 seconds. cached says when that happened, and asOf says when the check was computed.",
      },
      {
        id: "read",
        title: "How to read the answer",
        items: [
          { term: "canBuy and reason", body: "canBuy is true when a normal wallet can buy the token right now, for that amount. When it is false, reason says why: issuer-approval (only wallets the issuer approved), paused, or no-route (Jupiter finds no way to buy it). Two reasons mean Tadashi could not find out, and say nothing about the token: rules-unread and quote-unavailable. Show those as \"try again\", never as a no." },
          { term: "issuerCan", body: "freeze, pause and moveOutOfWallet, each true or false. It is null when the token's rules could not be read. Null never means the issuer can do nothing." },
          { term: "tracks", body: "How much of the real stock one token is. sharesPerToken is 1: every issuer Tadashi covers designs its token to track one share. balanceMultiplier is read on the mint: issuers raise it over time when they reinvest dividends or apply other adjustments such as splits, so 1.0028 means balances have been adjusted +0.28% since the token came out. It is not what one holder received. It is null when the token has no such multiplier." },
          { term: "quote", body: "What Jupiter quotes for that amount: the shares you would get, the cost per share, how much the buy moves the price, and the route. Jupiter's own fee is inside the price. Tadashi's buy fee is not: tadashi.app adds {fee} when someone buys there, so the page shows a slightly higher price than the API." },
          { term: "estimatedClose and gapVsEstimatedClosePct", body: "The estimated close is Tadashi's own number: the median price of the stock's tokens in the sample Tadashi takes when the US market closes. The gap is the quoted cost per share against it, in percent. While the US market is closed, the gap is what you pay over or under the last close. While it is open, most of the gap is the stock moving during the day. market says which one applies." },
          { term: "flags", body: "Tadashi's own data checks on a token. peers: 5% or more away from the stock's other tokens. thin: the buy moves the price 1% or more. far: 5% or more from the estimated close while the US market is open. An empty list means none applied." },
          { term: "answer", body: "The same sentences tadashi.app shows: one verdict and the three facts. They state facts and never name a token to buy. You can show them as they are." },
        ],
      },
      {
        id: "tokens",
        title: "List tokens and their rules",
        body: ["GET /api/v1/tokens returns every token Tadashi covers, with who can hold it and what its issuer can do. Add ?ticker=TSLA for one stock, or ask for one token with GET /api/v1/tokens/{mint}. It carries no prices and no quotes, so it is quick: use it to label the tokens in a list."],
        code: CODE_TOKENS,
        note: "access is open (any wallet can hold it), issuer-approval (only wallets the issuer approved), paused, or unknown (the rules could not be read right now).",
      },
      {
        id: "wallet",
        title: "Check what a wallet holds",
        body: [
          "GET /api/v1/wallet/{address} returns the stock tokens a Solana address holds: how many, what they are worth at Jupiter's price, and what the issuer can do to each one.",
          "It reads public data. Nobody connects a wallet or signs anything.",
        ],
        code: CODE_WALLET,
      },
      {
        id: "changes",
        title: "What changed in the rules",
        body: [
          "Tadashi reads every token's rules on Solana every hour and keeps what changed. GET /api/v1/changes returns those changes, newest first: transfers paused, new holders frozen, the issuer gaining or losing a power (freeze, move out of any wallet, pause), a transfer hook turned on or off, and balance adjustments.",
          "Narrow it with ?ticker=NVDA or ?mint=, and ?since= (by default, the last 30 days). A token whose rules could not be read is never reported as a change.",
        ],
        code: CODE_CHANGES,
        note: "Use it to tell your users when something changed in a token they hold.",
      },
      {
        id: "webhook",
        title: "Webhook: hear about changes right away",
        body: [
          "With Starter or Pro, PUT /api/v1/webhook with an https address. When the hourly watch sees a rule change in a covered token, Tadashi sends that address one POST with the changes, in the same shape as /api/v1/changes: {\"event\": \"rules.changed\", \"at\", \"count\", \"changes\"}.",
          "Each POST carries x-tadashi-signature: sha256= and the HMAC-SHA256 of the raw body made with your secret. Check it before you trust the body. The secret is shown once, when you set the address; setting it again makes a new one.",
          "POST /api/v1/webhook sends a test event, GET shows the address and the last delivery, DELETE removes it. There is one try per change and no retries: if your server was down, GET /api/v1/changes?since= catches you up. None of this counts as a call.",
        ],
        code: CODE_WEBHOOK,
        note: "Only https addresses on public host names are called.",
      },
      {
        id: "usage",
        title: "Limits and usage",
        body: ["Every answer carries your limits in its headers. GET /api/v1/usage shows the calls you made this month and each day, and asking for it is not counted as a call."],
        list: [
          "x-ratelimit-limit and x-ratelimit-remaining: calls per minute.",
          "x-quota-limit and x-quota-remaining: calls this month.",
          "x-quota-reset: when the month starts again. Months are calendar months in UTC.",
        ],
        code: CODE_USAGE,
        note: "A call Tadashi could not answer (an error 502 or 503) is not counted.",
      },
      {
        id: "errors",
        title: "Errors",
        body: ["An error is JSON with a code and a message."],
        code: CODE_ERROR,
        list: [
          "400 invalid-request: something in the request is wrong. The message says what.",
          "401 unauthorized: no key, or a key Tadashi doesn't know.",
          "402 payment-required: no key and no payment, or a payment that was not accepted. The message says why.",
          "403 key-disabled: the key was switched off.",
          "404 not-covered: a stock or token Tadashi doesn't cover.",
          "429 rate-limited: over your calls per minute. 429 quota-exceeded: the month is used up. The retry-after header says how many seconds to wait.",
          "502 upstream-unavailable: Solana or Jupiter didn't answer. 503 busy: too many new checks at once. Wait a few seconds and try again.",
        ],
      },
      {
        id: "plans",
        title: "Plans",
        body: ["One call is one request to any endpoint. Every plan gets the same data."],
        items: [
          { term: "Trial · free", body: "{trial.month} calls a month, {trial.minute} a minute. To try the API and build your integration." },
          { term: "Starter · {starter.price} a month", body: "{starter.month} calls a month, {starter.minute} a minute." },
          { term: "Pro · {pro.price} a month", body: "{pro.month} calls a month, {pro.minute} a minute." },
        ],
        note: "Need more than Pro? Write to us.",
      },
      {
        id: "key",
        title: "How to get a key",
        body: [
          "Connect your wallet below and sign a message: your Trial key appears right away. From code, POST /api/v1/keys does the same with a wallet's signature, so an AI agent with a wallet can get its own.",
          "A paid plan starts when you pay for it. The next section says how.",
          "A key is yours alone. Keep it private. If you lose it or it leaks, replace it here with the same wallet: the old one stops working.",
        ],
        link: { href: ASK_KEY, label: CONTACT_EMAIL },
      },
      {
        id: "pay",
        title: "Paying for a plan",
        body: ["Plans are paid in USDC on Solana, straight to Tadashi's treasury wallet. One payment of the plan's price turns the plan on for 30 days. There is no card and no subscription: nothing renews by itself."],
        list: [
          "Ask how to pay: GET /api/v1/billing returns the address, your payment reference and a Solana Pay link for each plan.",
          "Pay. A wallet that reads Solana Pay links (Phantom or Solflare, for example) opens the link or scans it as a QR code. From code, send the USDC with the reference added to the transfer as a read-only account. The reference is what ties the payment to your key.",
          "Confirm: POST /api/v1/billing/confirm with the plan you paid for. Tadashi reads the payment on Solana and turns the plan on. Paying twice the price pays for 60 days.",
        ],
        code: CODE_PAY,
        note: "When the paid time ends, the key goes back to the Trial limits until the next payment. A payment on Solana can't be reversed: if something went wrong with yours, or you paid without the reference, write to us with the transaction signature.",
      },
      {
        id: "per-call",
        title: "Pay per call, without a key",
        body: ["No account, no key and no plan: a program with a Solana wallet can pay for each call by itself, {call.price} in USDC. It uses x402, an open standard for paying over HTTP, so a client that already speaks it works without changes."],
        list: [
          "Ask without a key. The answer is 402 and its PAYMENT-REQUIRED header says the price and where it is paid.",
          "Sign the USDC transfer and send the same request with the PAYMENT-SIGNATURE header. The official x402 libraries do both steps for you.",
          "You get the data, and the PAYMENT-RESPONSE header has the transaction on Solana. The network's fee is not yours to pay.",
        ],
        code: CODE_X402,
        note: "It works for checks, tokens, wallets and changes, and for the tools of the MCP server. If Tadashi can't answer, nothing is charged. If the connection drops, the same request with the same payment gets the same answer for 10 minutes, without paying again.",
      },
      {
        id: "pages",
        title: "Programs that read the pages",
        body: ["The pages are free to read, for programs too, up to {free.program} pages a day. After that the page answers 402 with the price of the same check as data."],
        list: [
          "Pay {call.price} at the page's own address with x402 and you get what the API answers, read at that moment.",
          "Send your API key to the same address and it counts as one call of your plan.",
          "Or wait: the free pages start again every day at 00:00 UTC. Nobody is blocked for good.",
        ],
        note: "People, search engines and AI assistants that link to the page don't pay. This documentation is always free. A person on a very busy connection may see a Continue button once a day.",
      },
      {
        id: "not",
        title: "What the API is not",
        list: [
          "It is not investment advice. It states facts read at one moment and never says what to buy.",
          "It is not a price feed. A quote is for one amount at one moment, and it changes.",
          "It doesn't buy or sell, and it never touches anyone's funds.",
          "It doesn't say what a token gives its holder. That is in each issuer's terms.",
          "It comes without a promise of uptime for now. When Solana or Jupiter don't answer, the API says so instead of guessing.",
        ],
        link: { href: "/terms", label: "Terms of use" },
      },
      {
        id: "machines",
        title: "For machines",
        body: ["The whole API is described in OpenAPI 3.1, so a code generator or an agent can read it without this page."],
        link: { href: OPENAPI_URL, label: "openapi.json" },
      },
    ],
  },
  es: {
    metaTitle: "API · Tadashi",
    metaDesc: "La revisión que Tadashi hace de una acción tokenizada en Solana, como datos para tu wallet, bot o app: si una wallet normal puede comprarla, qué puede hacer el emisor y el precio frente al cierre estimado.",
    kicker: "API",
    title: "La revisión, dentro de tu propio producto",
    lead: "La revisión que tadashi.app hace de una acción tokenizada, como datos: si una wallet normal puede comprar el token, qué puede hacerle su emisor y qué tan lejos está su precio del cierre estimado. Para wallets, bots, trackers y apps que muestran tokens de acciones en Solana.",
    cta: { href: "/developers#key", label: "Obtener una clave gratis" },
    sections: [
      {
        id: "what",
        title: "Qué responde una llamada",
        body: ["Quien va a comprar una acción tokenizada tiene tres preguntas. Una llamada las responde para todos los tokens de una acción, con los números y con frases listas para mostrar."],
        items: [
          { term: "¿Una wallet normal puede comprarlo?", body: "Algunos tokens solo funcionan en wallets que su emisor aprobó, y una compra desde cualquier otra wallet falla. Otros tienen las transferencias pausadas. La API dice cuáles se pueden comprar ahora y por qué los demás no." },
          { term: "¿Qué puede hacer el emisor?", body: "Congelar los tokens, pausar las transferencias o sacarlos de una wallet. Tadashi lo lee de las reglas del propio token en Solana." },
          { term: "¿Cuánto cuesta con este monto?", body: "Una cotización real para los dólares que mandas, por acción, comparada con el cierre estimado de la acción." },
        ],
        note: "Tadashi cubre hoy {stocks} acciones y {tokens} tokens. La API los lista.",
      },
      {
        id: "start",
        title: "Tu primera llamada",
        body: ["Manda tu clave en el encabezado Authorization. Llama a la API desde tu servidor, nunca desde un navegador ni desde el código de una app: quien ve la clave puede usarla."],
        code: CODE_FIRST,
        note: "Las respuestas son JSON. Las horas van en ISO 8601, en UTC. El dinero va en dólares de EE. UU.",
      },
      {
        id: "check",
        title: "Revisar una acción",
        body: ["GET /api/v1/check recibe una acción y un monto. Devuelve todos los tokens de esa acción: si se pueden comprar, qué puede hacer su emisor, una cotización para ese monto y la respuesta en palabras."],
        list: [
          "ticker (obligatorio): la acción, por ejemplo NVDA o TSLA.",
          "amount: dólares con los que se compra, de 2 a 100,000. Por defecto 500. El precio depende del monto, porque una compra más grande mueve más el precio.",
          "lang: en, es, pt o ja, el idioma de las frases de answer. Por defecto en.",
        ],
        code: CODE_CHECK,
        note: "Una revisión de la misma acción y el mismo monto se reutiliza hasta 30 segundos. cached dice cuándo pasó eso, y asOf dice cuándo se calculó la revisión.",
      },
      {
        id: "read",
        title: "Cómo leer la respuesta",
        items: [
          { term: "canBuy y reason", body: "canBuy es true cuando una wallet normal puede comprar el token ahora, con ese monto. Cuando es false, reason dice por qué: issuer-approval (solo wallets que el emisor aprobó), paused (en pausa) o no-route (Jupiter no encuentra cómo comprarlo). Dos razones significan que Tadashi no pudo averiguarlo, y no dicen nada del token: rules-unread y quote-unavailable. Muéstralas como \"intenta de nuevo\", nunca como un no." },
          { term: "issuerCan", body: "freeze (congelar), pause (pausar) y moveOutOfWallet (sacar de la wallet), cada uno true o false. Es null cuando no se pudieron leer las reglas del token. Null nunca significa que el emisor no puede hacer nada." },
          { term: "tracks", body: "Cuánto de la acción real es un token. sharesPerToken es 1: cada emisor que Tadashi cubre diseña su token para seguir a una acción. balanceMultiplier se lee del mint: los emisores lo suben con el tiempo cuando reinvierten dividendos o aplican otros ajustes, como splits, así que 1.0028 significa que los saldos se ajustaron +0,28% desde que salió el token. No es lo que cobró una persona. Es null cuando el token no tiene ese multiplicador." },
          { term: "quote", body: "Lo que Jupiter cotiza para ese monto: las acciones que recibirías, el costo por acción, cuánto mueve el precio la compra y la ruta. La comisión de Jupiter ya está dentro del precio. La comisión de compra de Tadashi no: tadashi.app suma {fee} cuando alguien compra ahí, así que la página muestra un precio un poco más alto que la API." },
          { term: "estimatedClose y gapVsEstimatedClosePct", body: "El cierre estimado es un número propio de Tadashi: la mediana del precio de los tokens de la acción en la muestra que Tadashi toma cuando cierra el mercado de EE. UU. La diferencia (gap) es el costo por acción cotizado frente a ese cierre, en porcentaje. Con el mercado de EE. UU. cerrado, la diferencia es lo que pagas por encima o por debajo del último cierre. Con el mercado abierto, casi toda la diferencia es la acción moviéndose durante el día. market dice cuál de los dos casos aplica." },
          { term: "flags", body: "Las revisiones de datos propias de Tadashi sobre un token. peers: 5% o más lejos de los otros tokens de la acción. thin: la compra mueve el precio 1% o más. far: 5% o más lejos del cierre estimado con el mercado de EE. UU. abierto. Una lista vacía significa que ninguna aplicó." },
          { term: "answer", body: "Las mismas frases que muestra tadashi.app: un veredicto y los tres datos. Dicen hechos y nunca nombran un token para comprar. Puedes mostrarlas tal cual." },
        ],
      },
      {
        id: "tokens",
        title: "Listar los tokens y sus reglas",
        body: ["GET /api/v1/tokens devuelve todos los tokens que Tadashi cubre, con quién puede tenerlos y qué puede hacer su emisor. Agrega ?ticker=TSLA para una sola acción, o pide un token con GET /api/v1/tokens/{mint}. No trae precios ni cotizaciones, así que responde rápido: úsalo para etiquetar los tokens de una lista."],
        code: CODE_TOKENS,
        note: "access es open (cualquier wallet puede tenerlo), issuer-approval (solo wallets que el emisor aprobó), paused (en pausa) o unknown (no se pudieron leer las reglas ahora).",
      },
      {
        id: "wallet",
        title: "Revisar lo que tiene una wallet",
        body: [
          "GET /api/v1/wallet/{address} devuelve los tokens de acciones que tiene una dirección de Solana: cuántos, cuánto valen al precio de Jupiter y qué puede hacer el emisor con cada uno.",
          "Lee datos públicos. Nadie conecta una wallet ni firma nada.",
        ],
        code: CODE_WALLET,
      },
      {
        id: "changes",
        title: "Qué cambió en las reglas",
        body: [
          "Tadashi lee las reglas de cada token en Solana cada hora y guarda lo que cambió. GET /api/v1/changes devuelve esos cambios, del más reciente al más antiguo: transferencias en pausa, wallets nuevas que empiezan congeladas, un poder que el emisor gana o pierde (congelar, sacar de cualquier wallet, pausar), un transfer hook que se enciende o se apaga, y ajustes de saldo.",
          "Filtra con ?ticker=NVDA o ?mint=, y con ?since= (por defecto, los últimos 30 días). Un token cuyas reglas no se pudieron leer nunca aparece como cambio.",
        ],
        code: CODE_CHANGES,
        note: "Úsalo para avisar a tus usuarios cuando algo cambió en un token que tienen.",
      },
      {
        id: "webhook",
        title: "Webhook: entérate de los cambios al momento",
        body: [
          "Con Starter o Pro, haz PUT /api/v1/webhook con una dirección https. Cuando la revisión de cada hora ve un cambio en las reglas de un token cubierto, Tadashi manda un POST a esa dirección con los cambios, con la misma forma que /api/v1/changes: {\"event\": \"rules.changed\", \"at\", \"count\", \"changes\"}.",
          "Cada POST lleva x-tadashi-signature: sha256= y el HMAC-SHA256 del cuerpo tal cual, hecho con tu secreto. Revísalo antes de confiar en el cuerpo. El secreto se muestra una vez, al poner la dirección; ponerla de nuevo crea uno nuevo.",
          "POST /api/v1/webhook manda un evento de prueba, GET muestra la dirección y la última entrega, DELETE la quita. Hay un intento por cambio y no se reintenta: si tu servidor estaba caído, GET /api/v1/changes?since= te pone al día. Nada de esto cuenta como llamada.",
        ],
        code: CODE_WEBHOOK,
        note: "Solo se llama a direcciones https en nombres de dominio públicos.",
      },
      {
        id: "usage",
        title: "Límites y uso",
        body: ["Cada respuesta trae tus límites en los encabezados. GET /api/v1/usage muestra las llamadas que hiciste este mes y cada día, y pedirlo no cuenta como llamada."],
        list: [
          "x-ratelimit-limit y x-ratelimit-remaining: llamadas por minuto.",
          "x-quota-limit y x-quota-remaining: llamadas de este mes.",
          "x-quota-reset: cuándo empieza de nuevo el mes. Los meses son meses de calendario, en UTC.",
        ],
        code: CODE_USAGE,
        note: "Una llamada que Tadashi no pudo responder (un error 502 o 503) no se cuenta.",
      },
      {
        id: "errors",
        title: "Errores",
        body: ["Un error es JSON con un código y un mensaje."],
        code: CODE_ERROR,
        list: [
          "400 invalid-request: algo en la llamada está mal. El mensaje dice qué.",
          "401 unauthorized: falta la clave, o Tadashi no la conoce.",
          "402 payment-required: no hay clave ni pago, o el pago no se aceptó. El mensaje dice por qué.",
          "403 key-disabled: la clave fue apagada.",
          "404 not-covered: una acción o un token que Tadashi no cubre.",
          "429 rate-limited: pasaste tus llamadas por minuto. 429 quota-exceeded: se acabaron las del mes. El encabezado retry-after dice cuántos segundos esperar.",
          "502 upstream-unavailable: Solana o Jupiter no respondieron. 503 busy: demasiadas revisiones nuevas a la vez. Espera unos segundos e intenta de nuevo.",
        ],
      },
      {
        id: "plans",
        title: "Planes",
        body: ["Una llamada es una petición a cualquier ruta. Todos los planes reciben los mismos datos."],
        items: [
          { term: "Trial · gratis", body: "{trial.month} llamadas al mes, {trial.minute} por minuto. Para probar la API y armar tu integración." },
          { term: "Starter · {starter.price} al mes", body: "{starter.month} llamadas al mes, {starter.minute} por minuto." },
          { term: "Pro · {pro.price} al mes", body: "{pro.month} llamadas al mes, {pro.minute} por minuto." },
        ],
        note: "¿Necesitas más que Pro? Escríbenos.",
      },
      {
        id: "key",
        title: "Cómo obtener una clave",
        body: [
          "Conecta tu wallet abajo y firma un mensaje: tu clave Trial aparece al momento. Desde código, POST /api/v1/keys hace lo mismo con la firma de una wallet, así que un agente de IA con wallet puede obtener la suya.",
          "Un plan de pago empieza cuando lo pagas. La siguiente sección dice cómo.",
          "Una clave es solo tuya. Mantenla privada. Si la pierdes o se filtra, cámbiala aquí con la misma wallet: la anterior deja de funcionar.",
        ],
        link: { href: ASK_KEY, label: CONTACT_EMAIL },
      },
      {
        id: "pay",
        title: "Cómo se paga un plan",
        body: ["Los planes se pagan en USDC en Solana, directo a la wallet de tesorería de Tadashi. Un pago por el precio del plan lo activa por 30 días. No hay tarjeta ni suscripción: nada se renueva solo."],
        list: [
          "Pregunta cómo pagar: GET /api/v1/billing devuelve la dirección, tu referencia de pago y un enlace de Solana Pay para cada plan.",
          "Paga. Una wallet que lee enlaces de Solana Pay (Phantom o Solflare, por ejemplo) abre el enlace o lo escanea como código QR. Desde código, envía el USDC con la referencia agregada a la transferencia como cuenta de solo lectura. La referencia es lo que une el pago con tu clave.",
          "Confirma: POST /api/v1/billing/confirm con el plan que pagaste. Tadashi lee el pago en Solana y activa el plan. Pagar el doble del precio paga 60 días.",
        ],
        code: CODE_PAY,
        note: "Cuando se acaba el tiempo pagado, la clave vuelve a los límites de Trial hasta el siguiente pago. Un pago en Solana no se puede revertir: si algo salió mal con el tuyo, o pagaste sin la referencia, escríbenos con la firma de la transacción.",
      },
      {
        id: "per-call",
        title: "Pagar por llamada, sin clave",
        body: ["Sin cuenta, sin clave y sin plan: un programa con una wallet de Solana puede pagar cada llamada por su cuenta, {call.price} en USDC. Usa x402, un estándar abierto para pagar por HTTP, así que un cliente que ya lo habla funciona sin cambios."],
        list: [
          "Pide sin clave. La respuesta es 402 y su cabecera PAYMENT-REQUIRED dice el precio y dónde se paga.",
          "Firma la transferencia de USDC y envía la misma petición con la cabecera PAYMENT-SIGNATURE. Las librerías oficiales de x402 hacen los dos pasos por ti.",
          "Recibes los datos, y la cabecera PAYMENT-RESPONSE trae la transacción en Solana. La comisión de la red no la pagas tú.",
        ],
        code: CODE_X402,
        note: "Sirve para revisiones, tokens, wallets y cambios, y para las herramientas del servidor MCP. Si Tadashi no puede responder, no se cobra nada. Si se corta la conexión, la misma petición con el mismo pago recibe la misma respuesta durante 10 minutos, sin pagar otra vez.",
      },
      {
        id: "pages",
        title: "Programas que leen las páginas",
        body: ["Leer las páginas es gratis, también para programas, hasta {free.program} páginas al día. Después, la página responde 402 con el precio de la misma revisión en forma de datos."],
        list: [
          "Paga {call.price} en la misma dirección de la página con x402 y recibes lo que responde la API, leído en ese momento.",
          "Envía tu clave de la API a esa misma dirección y cuenta como una llamada de tu plan.",
          "O espera: las páginas gratis empiezan de nuevo cada día a las 00:00 UTC. Nadie queda bloqueado para siempre.",
        ],
        note: "Las personas, los buscadores y los asistentes de IA que enlazan a la página no pagan. Esta documentación siempre es gratis. Una persona en una conexión con mucho uso puede ver un botón de Continuar una vez al día.",
      },
      {
        id: "not",
        title: "Lo que la API no es",
        list: [
          "No es asesoría de inversión. Dice hechos leídos en un momento y nunca dice qué comprar.",
          "No es una fuente de precios. Una cotización vale para un monto en un momento, y cambia.",
          "No compra ni vende, y nunca toca los fondos de nadie.",
          "No dice qué le da un token a quien lo tiene. Eso está en los términos de cada emisor.",
          "Por ahora no promete un tiempo de servicio. Cuando Solana o Jupiter no responden, la API lo dice en vez de adivinar.",
        ],
        link: { href: "/terms", label: "Términos de uso" },
      },
      {
        id: "machines",
        title: "Para máquinas",
        body: ["Toda la API está descrita en OpenAPI 3.1, así que un generador de código o un agente puede leerla sin esta página."],
        link: { href: OPENAPI_URL, label: "openapi.json" },
      },
    ],
  },
};

const DOCS: Record<DocSlug, Record<Lang, Doc>> = {
  how: { ...how, pt: PT_DOCS.how, ja: JA_DOCS.how },
  contact: { ...contact, pt: PT_DOCS.contact, ja: JA_DOCS.contact },
  terms: { ...terms, pt: PT_DOCS.terms, ja: JA_DOCS.terms },
  developers: { ...developers, pt: PT_DOCS.developers, ja: JA_DOCS.developers },
};

export const isDocSlug = (s: string): s is DocSlug => (DOC_SLUGS as readonly string[]).includes(s);

/** What the pages fill in besides the fee: the plans' prices and limits, and how much Tadashi covers. */
const FACTS: [string, string][] = [
  ...PLAN_IDS.flatMap((id): [string, string][] => [
    [`{${id}.price}`, `$${PLANS[id].priceUsd}`],
    [`{${id}.priceRaw}`, String(PLANS[id].priceUsd)],
    [`{${id}.month}`, formatCount(PLANS[id].perMonth)],
    [`{${id}.monthRaw}`, String(PLANS[id].perMonth)],
    [`{${id}.left}`, String(PLANS[id].perMonth - 1250)],
    [`{${id}.minute}`, String(PLANS[id].perMinute)],
  ]),
  ["{call.price}", `$${PRICE_USD}`],
  ["{free.program}", String(FREE_PAGES.program)],
  ["{stocks}", String(SOLANA_STOCKS.length)],
  ["{tokens}", String(SOLANA_STOCKS.reduce((n, s) => n + s.versions.length, 0))],
];

/** The page in one language, with `{fee}` and the plans' numbers filled in everywhere. */
export function getDoc(slug: DocSlug, lang: Lang, fee: string): Doc {
  const fill = (s: string) => FACTS.reduce((t, [k, v]) => t.replaceAll(k, v), s.replaceAll("{fee}", fee));
  const d = DOCS[slug][lang];
  return {
    ...d,
    lead: fill(d.lead),
    sections: d.sections.map((s) => ({
      ...s,
      title: fill(s.title),
      body: s.body?.map(fill),
      list: s.list?.map(fill),
      note: s.note ? fill(s.note) : undefined,
      code: s.code ? fill(s.code) : undefined,
      items: s.items?.map((i) => ({ ...i, term: fill(i.term), body: fill(i.body) })),
    })),
  };
}

/** An in-app link gets the language in front; a full address (https, mailto) is left as it is. */
export const docHref = (lang: Lang, href: string) => (/^(https?:|mailto:)/.test(href) ? href : `/${lang}${href}`);
