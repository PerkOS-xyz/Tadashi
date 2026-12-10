// Copy in English and Spanish. Plain language first; numbers in dollars.
export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);

const en = {
  tagline: "Stock Tokens",
  builtBy: "Built by PerkOS",
  heroTitle: "Which version should I buy, and what does it really cost?",
  heroBody: "The same US stock comes in several tokens on Solana. Tadashi puts them side by side against the real stock's last close, before you buy.",
  searchPlaceholder: "Search a stock: NVDA, Tesla, SPY…",
  searchEmpty: "No stock matches that yet. Tadashi covers these:",
  marketOpen: "US market open",
  marketClosed: "US market closed",
  lastClose: "Last close",
  nextOpen: "Opens",
  closedNote: "While the market is closed, token prices can drift away from the stock.",
  openNote: "While the market is open, tokens track the stock closely.",
  stocksTitle: "Stocks on Solana",
  colStock: "Stock",
  colVersions: "Versions",
  colCheapest: "Cheapest now",
  colVsClose: "vs. last close",
  versionsCount: (n: number) => `${n} on Solana`,
  loading: "Reading prices…",
  errorPrices: "Prices didn't load right now. Try again in a minute.",
  compareTitle: (s: string) => `Which ${s} should I buy?`,
  compareBody: "One stock, several issuers. Same share underneath, different price and different market.",
  closedAt: (s: string) => `${s} closed at`,
  measuredHow: "How we measure the close",
  measuredBody: (n: number) =>
    `Median price of the ${n} most-traded tokenized versions at the 4:00 pm ET close, from CoinGecko. It usually lands within 1% of the official close.`,
  verdictClosed: (ver: string, issuer: string, price: string, gap: string) =>
    `The cheapest version you can buy right now is ${ver} from ${issuer}, at ${price}: ${gap} the last close.`,
  verdictOpen: (ver: string, issuer: string, price: string) =>
    `The market is open, so every version tracks the stock. The cheapest right now is ${ver} from ${issuer}, at ${price}.`,
  verdictNone: "No version of this stock is trading on Solana right now.",
  above: "above",
  below: "below",
  atClose: "right at",
  driftNote: (when: string) =>
    `Token prices move while the US market is closed. It opens ${when}; then they go back to tracking the stock. Whether to wait is your call.`,
  issuer: "Issuer",
  price: "Price",
  volume: "Traded, 24h",
  status: "Status",
  tradable: "Trading",
  notTradable: "No recent trades",
  notTradableHint: "The price shown is old. You likely can't buy at it.",
  cheapest: "Cheapest",
  details: "Details",
  mint: "Mint address",
  viewOnSolscan: "View on Solscan",
  back: "All stocks",
  notFound: "We don't cover that stock yet.",
  footerNfa: "Not financial advice. Tadashi measures costs; it doesn't recommend investments.",
  footerUs: "Buying inside the app isn't available to US persons.",
  amountLabel: "If I put in",
  amountCustom: "Other amount",
  amountGo: "Check",
  verdictBuy: (amount: string, ver: string, issuer: string, shares: string, cost: string) =>
    `For ${amount}, the best you can get right now is ${ver} from ${issuer}: ${shares} shares at ${cost} each, all-in.`,
  verdictBuyGap: (gap: string) => `That is ${gap} the last close.`,
  verdictNoBuy: "Right now no version of this stock can be bought on Solana through Jupiter.",
  costPerShare: "All-in per share",
  youGet: "You get",
  impact: "Price impact",
  vsBest: "vs. best",
  notOnJupiter: "Not on Jupiter",
  notOnJupiterHint: "No route on Solana's main exchange right now. The issuer may sell it through its own app, after sign-up.",
  routeVia: "Route",
  listedPrice: "Listed price",
  sharesUnit: "shares",
  quoteNote: "Quotes from Jupiter, refreshed every 30 seconds, 0.5% max slippage. The all-in price includes pool fees and price impact; your wallet's network fee is extra (a fraction of a cent).",
  issuerOnly: "Issuer-approved wallets only",
  issuerOnlyHint: "New holders start frozen: the issuer has to approve your wallet first. A normal purchase would fail.",
  pausedLabel: "Transfers paused",
  pausedHint: "The issuer has paused transfers of this token right now.",
  controlsTitle: "What the issuer can do",
  ctrlFreeze: "Freeze your tokens",
  ctrlMove: "Move tokens out of any wallet",
  ctrlPause: "Pause all transfers",
  ctrlHook: "Run its own code on every transfer",
  ctrlNone: "None of the usual controls",
  connect: "Connect wallet",
  myDashboard: "My dashboard",
  disconnect: "Disconnect",
  dashTitle: "Your stock tokens",
  dashConnectFirst: "Connect a Solana wallet to see the stock tokens you hold and how each one compares.",
  viewBasic: "Basic",
  viewExpert: "Expert",
  dashEmpty: "This wallet doesn't hold any of the stock tokens Tadashi covers yet.",
  dashEmptyCta: "Check a stock before you buy:",
  dashTotal: (n: number, total: string) => `You hold ${n} stock token${n === 1 ? "" : "s"}, worth ${total} at today's prices.`,
  dashHolding: (amount: string, sym: string, value: string) => `${amount} ${sym}, worth ${value}.`,
  dashGap: (gap: string) => `It trades ${gap} the last close.`,
  dashBetter: (sym: string, issuer: string, pctCheaper: string) => `${sym} from ${issuer} costs ${pctCheaper} less right now.`,
  dashCheck: "Check this stock",
  colHolding: "Holding",
  colAmount: "Amount",
  colValue: "Value",
  colPrice: "Price",
  loadingWallet: "Reading your wallet…",
  errorWallet: "We couldn't read this wallet right now. Try again in a minute.",
  footerData: "Data: CoinGecko, Jupiter",
};

type Dict = typeof en;

const es: Dict = {
  tagline: "Acciones tokenizadas",
  builtBy: "Hecho por PerkOS",
  heroTitle: "¿Qué versión compro y cuánto me cuesta de verdad?",
  heroBody: "La misma acción de EE. UU. existe en varios tokens en Solana. Tadashi los pone lado a lado contra el último cierre de la acción real, antes de que compres.",
  searchPlaceholder: "Busca una acción: NVDA, Tesla, SPY…",
  searchEmpty: "Todavía no tenemos esa acción. Tadashi cubre estas:",
  marketOpen: "Bolsa de EE. UU. abierta",
  marketClosed: "Bolsa de EE. UU. cerrada",
  lastClose: "Último cierre",
  nextOpen: "Abre",
  closedNote: "Con la bolsa cerrada, el precio de los tokens puede alejarse del de la acción.",
  openNote: "Con la bolsa abierta, los tokens siguen de cerca a la acción.",
  stocksTitle: "Acciones en Solana",
  colStock: "Acción",
  colVersions: "Versiones",
  colCheapest: "La más barata",
  colVsClose: "vs. último cierre",
  versionsCount: (n: number) => `${n} en Solana`,
  loading: "Leyendo precios…",
  errorPrices: "Los precios no cargaron. Intenta de nuevo en un minuto.",
  compareTitle: (s: string) => `¿Qué ${s} compro?`,
  compareBody: "Una acción, varios emisores. La misma acción por debajo, con otro precio y otro mercado.",
  closedAt: (s: string) => `${s} cerró en`,
  measuredHow: "Cómo medimos el cierre",
  measuredBody: (n: number) =>
    `Precio mediano de las ${n} versiones tokenizadas más negociadas al cierre de las 4:00 pm ET, según CoinGecko. Suele quedar a menos de 1% del cierre oficial.`,
  verdictClosed: (ver: string, issuer: string, price: string, gap: string) =>
    `La versión más barata que puedes comprar ahora es ${ver} de ${issuer}, a ${price}: ${gap} del último cierre.`,
  verdictOpen: (ver: string, issuer: string, price: string) =>
    `La bolsa está abierta, así que todas las versiones siguen a la acción. La más barata ahora es ${ver} de ${issuer}, a ${price}.`,
  verdictNone: "Ninguna versión de esta acción se está negociando en Solana ahora.",
  above: "por encima",
  below: "por debajo",
  atClose: "justo en el precio",
  driftNote: (when: string) =>
    `El precio de los tokens se mueve mientras la bolsa de EE. UU. está cerrada. Abre ${when}; entonces vuelven a seguir a la acción. Esperar o no lo decides tú.`,
  issuer: "Emisor",
  price: "Precio",
  volume: "Negociado, 24 h",
  status: "Estado",
  tradable: "Se negocia",
  notTradable: "Sin operaciones recientes",
  notTradableHint: "El precio que se ve es viejo. Probablemente no puedas comprar a ese precio.",
  cheapest: "La más barata",
  details: "Detalles",
  mint: "Dirección del mint",
  viewOnSolscan: "Ver en Solscan",
  back: "Todas las acciones",
  notFound: "Todavía no cubrimos esa acción.",
  footerNfa: "No es asesoría financiera. Tadashi mide costos; no recomienda inversiones.",
  footerUs: "Comprar dentro de la app no está disponible para personas de EE. UU.",
  amountLabel: "Si pongo",
  amountCustom: "Otro monto",
  amountGo: "Revisar",
  verdictBuy: (amount: string, ver: string, issuer: string, shares: string, cost: string) =>
    `Con ${amount}, lo mejor que consigues ahora es ${ver} de ${issuer}: ${shares} acciones a ${cost} cada una, con todo incluido.`,
  verdictBuyGap: (gap: string) => `Eso es ${gap} del último cierre.`,
  verdictNoBuy: "Ahora mismo ninguna versión de esta acción se puede comprar en Solana a través de Jupiter.",
  costPerShare: "Por acción, todo incluido",
  youGet: "Recibes",
  impact: "Impacto en precio",
  vsBest: "vs. la mejor",
  notOnJupiter: "No está en Jupiter",
  notOnJupiterHint: "No hay ruta en el exchange principal de Solana ahora. Puede que el emisor la venda en su propia app, con registro.",
  routeVia: "Ruta",
  listedPrice: "Precio listado",
  sharesUnit: "acciones",
  quoteNote: "Cotizaciones de Jupiter, actualizadas cada 30 segundos, con deslizamiento máximo de 0.5%. El precio todo incluido suma las comisiones de los pools y el impacto en precio; la comisión de red de tu wallet va aparte (una fracción de centavo).",
  issuerOnly: "Solo wallets aprobadas por el emisor",
  issuerOnlyHint: "Los nuevos dueños empiezan congelados: el emisor tiene que aprobar tu wallet antes. Una compra normal fallaría.",
  pausedLabel: "Transferencias pausadas",
  pausedHint: "El emisor pausó las transferencias de este token por ahora.",
  controlsTitle: "Qué puede hacer el emisor",
  ctrlFreeze: "Congelar tus tokens",
  ctrlMove: "Sacar tokens de cualquier wallet",
  ctrlPause: "Pausar todas las transferencias",
  ctrlHook: "Ejecutar su propio código en cada transferencia",
  ctrlNone: "Ninguno de los controles habituales",
  connect: "Conectar wallet",
  myDashboard: "Mi panel",
  disconnect: "Desconectar",
  dashTitle: "Tus acciones tokenizadas",
  dashConnectFirst: "Conecta una wallet de Solana para ver las acciones tokenizadas que tienes y cómo se compara cada una.",
  viewBasic: "Básico",
  viewExpert: "Experto",
  dashEmpty: "Esta wallet todavía no tiene ninguna de las acciones tokenizadas que cubre Tadashi.",
  dashEmptyCta: "Revisa una acción antes de comprar:",
  dashTotal: (n: number, total: string) => `Tienes ${n} ${n === 1 ? "acción tokenizada" : "acciones tokenizadas"}, que valen ${total} a precios de hoy.`,
  dashHolding: (amount: string, sym: string, value: string) => `${amount} ${sym}, que valen ${value}.`,
  dashGap: (gap: string) => `Cotiza ${gap} del último cierre.`,
  dashBetter: (sym: string, issuer: string, pctCheaper: string) => `${sym} de ${issuer} cuesta ${pctCheaper} menos ahora.`,
  dashCheck: "Revisar esta acción",
  colHolding: "Tenencia",
  colAmount: "Cantidad",
  colValue: "Valor",
  colPrice: "Precio",
  loadingWallet: "Leyendo tu wallet…",
  errorWallet: "No pudimos leer esta wallet ahora. Intenta de nuevo en un minuto.",
  footerData: "Datos: CoinGecko, Jupiter",
};

export const dict = (lang: Lang): Dict => (lang === "es" ? es : en);

const LOCALE: Record<Lang, string> = { en: "en-US", es: "es-MX" };

export function usd(lang: Lang, n: number, digits = 2) {
  return new Intl.NumberFormat(LOCALE[lang], { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function compactUsd(lang: Lang, n: number) {
  return new Intl.NumberFormat(LOCALE[lang], { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function pct(n: number) {
  const s = Math.abs(n).toFixed(1);
  return n > 0.05 ? `+${s}%` : n < -0.05 ? `−${s}%` : "0.0%";
}

/** "Wed, Dec 9, 4:00 PM ET" / "mié, 9 dic, 4:00 p.m. ET" */
export function nyTime(lang: Lang, d: Date) {
  const s = new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(d);
  return `${s} ET`;
}

export function shares(lang: Lang, n: number) {
  return new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: n < 1 ? 4 : 3 }).format(n);
}

/** "3.9% below" / "1.4% above": the word carries the direction, so the number has no sign. */
export function gapPhrase(lang: Lang, g: number) {
  const t = dict(lang);
  if (Math.abs(g) < 0.05) return t.atClose;
  return `${Math.abs(g).toFixed(1)}% ${g > 0 ? t.above : t.below}`;
}
