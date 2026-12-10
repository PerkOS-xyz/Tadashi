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
