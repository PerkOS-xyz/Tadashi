// The long-form pages: How it works, Contact and Terms. Plain text in both languages, kept out of lib/i18n.ts
// because it is prose, not interface labels. `{fee}` is replaced with the buy fee the server is running with.
import type { Lang } from "@/lib/i18n";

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

export const DOC_SLUGS = ["how", "contact", "terms"] as const;
export type DocSlug = (typeof DOC_SLUGS)[number];

export const CONTACT_EMAIL = "contact@perkos.xyz";
export const X_HANDLE = "PerkOS_Tadashi";
export const ISSUES_URL = "https://github.com/PerkOS-xyz/Tadashi/issues";
/** A real receipt anchored on Solana mainnet (NVDA, $500, 14 Dec 2026). */
const SAMPLE_RECEIPT = "/r/a25a4a83ec70";
const TRY_IT = "/s/NVDA?amount=500";

const how: Record<Lang, Doc> = {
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

const contact: Record<Lang, Doc> = {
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

const terms: Record<Lang, Doc> = {
  en: {
    metaTitle: "Terms of use · Tadashi",
    metaDesc: "The terms for using Tadashi: what it is, what it isn't, how buying works, what a receipt makes public and what data is kept.",
    kicker: "Terms of use",
    title: "Terms of use",
    lead: "The rules for using Tadashi, in plain words. By using tadashi.app you accept them. If you don't agree, please don't use it.",
    updated: "Last updated: 14 December 2026",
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
          "Buying inside the app isn't available to US persons, or to people in the United Kingdom, Canada or Australia. Before buying you declare that you are not a US person. You must not use a VPN or any other means to get around this, and you are responsible for following the laws of the place where you live.",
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
          "To stop abuse, the server uses your network address for a few minutes to limit the number of requests. The companies that host the app and connect wallets receive the technical data any website receives, such as your network address.",
          "What we keep is the receipts you choose to create.",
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
    updated: "Última actualización: 14 de diciembre de 2026",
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
          "Comprar dentro de la app no está disponible para personas de EE. UU., ni para quienes están en Reino Unido, Canadá o Australia. Antes de comprar declaras que no eres una persona de EE. UU. No debes usar una VPN ni ningún otro medio para saltarte esta restricción, y eres responsable de cumplir las leyes del lugar donde vives.",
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
          "Para frenar abusos, el servidor usa tu dirección de red durante unos minutos para limitar la cantidad de pedidos. Las empresas que alojan la app y conectan las wallets reciben los datos técnicos que recibe cualquier sitio web, como tu dirección de red.",
          "Lo que guardamos son los recibos que tú decides crear.",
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

const DOCS: Record<DocSlug, Record<Lang, Doc>> = { how, contact, terms };

export const isDocSlug = (s: string): s is DocSlug => (DOC_SLUGS as readonly string[]).includes(s);

/** The page in one language, with `{fee}` filled in everywhere. */
export function getDoc(slug: DocSlug, lang: Lang, fee: string): Doc {
  const fill = (s: string) => s.replaceAll("{fee}", fee);
  const d = DOCS[slug][lang];
  return {
    ...d,
    lead: fill(d.lead),
    sections: d.sections.map((s) => ({
      ...s,
      body: s.body?.map(fill),
      list: s.list?.map(fill),
      note: s.note ? fill(s.note) : undefined,
      items: s.items?.map((i) => ({ ...i, body: fill(i.body) })),
    })),
  };
}

/** An in-app link gets the language in front; a full address (https, mailto) is left as it is. */
export const docHref = (lang: Lang, href: string) => (/^(https?:|mailto:)/.test(href) ? href : `/${lang}${href}`);
