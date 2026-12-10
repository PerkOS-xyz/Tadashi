import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { getCompare, stockByTicker } from "@/lib/compare";

export const alt = "Tadashi: one stock, several tokens on Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const ISSUER_COLOR: [string, string][] = [["xStocks", "#14F195"], ["Ondo", "#03E1FF"], ["Backpack", "#DC1FFF"], ["Securitize", "#F5B544"]];
const colorOf = (issuer: string) => ISSUER_COLOR.find(([k]) => issuer.startsWith(k))?.[1] ?? "#A19CB8";

/**
 * The share card of a stock page: the stock, how many Solana versions it has and each one's price against the last close.
 * Amount-free on purpose: the page answers "which costs you less for your amount". Facts only, no recommendation.
 * Note: the font is a subset (assets/fonts); keep to letters, digits, $ % . , : · – and Spanish accents.
 */
export default async function Image({ params }: { params: Promise<{ lang: string; ticker: string }> }) {
  await connection();
  const { lang, ticker } = await params;
  const es = lang === "es";
  const font = await readFile(join(process.cwd(), "assets/fonts/ShipporiMincho-Bold-subset.ttf"));
  const stock = stockByTicker(ticker);
  const data = stock ? await getCompare(stock.ticker, new Date()).catch(() => null) : null;

  const versions = (data?.versions ?? stock?.versions.map((v) => ({ ...v, priceUsd: null, gapPct: null, tradable: false, volume24hUsd: null })) ?? [])
    .slice()
    .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  const shown = versions.slice(0, 4);
  const more = versions.length - shown.length;
  const issuers = new Set(versions.map((v) => v.issuer)).size;
  const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gapWords = (g: number | null) => {
    if (g == null) return "";
    const p = Math.abs(g).toFixed(2) + "%";
    if (Math.abs(g) < 0.005) return es ? "igual al cierre" : "same as the close";
    return es ? `${p} ${g > 0 ? "sobre" : "bajo"} el cierre` : `${p} ${g > 0 ? "above" : "below"} the close`;
  };
  const sym = stock?.ticker ?? ticker.toUpperCase();
  const count = es
    ? `${versions.length} ${versions.length === 1 ? "versión" : "versiones"} · ${issuers} ${issuers === 1 ? "emisor" : "emisores"}`
    : `${versions.length} ${versions.length === 1 ? "version" : "versions"} · ${issuers} ${issuers === 1 ? "issuer" : "issuers"}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#08070D", color: "#F2EFFB", padding: "44px 64px 40px", fontFamily: "Shippori", position: "relative" }}>
        <div style={{ position: "absolute", top: -140, right: -100, width: 560, height: 560, borderRadius: 9999, background: "rgba(153,69,255,0.22)", filter: "blur(90px)", display: "flex" }} />
        <div style={{ position: "absolute", bottom: -180, left: -120, width: 480, height: 480, borderRadius: 9999, background: "rgba(20,241,149,0.10)", filter: "blur(90px)", display: "flex" }} />

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945FF, #5FA4D6, #14F195)", color: "#08070D", fontSize: 40 }}>正</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 30 }}>Tadashi</div>
              <div style={{ fontSize: 18, color: "#A19CB8" }}>{es ? "Acciones tokenizadas en Solana" : "Stock tokens on Solana"}</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 20, color: "#A19CB8" }}>{count}</div>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 22, marginTop: 26 }}>
          <div style={{ fontSize: 84, lineHeight: 1 }}>{sym}</div>
          <div style={{ fontSize: 40, color: "#A19CB8" }}>{es ? "en Solana" : "on Solana"}</div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#A19CB8", marginTop: 14 }}>
          {stock ? (es ? `${stock.name}: la misma acción, distinto precio según el emisor.` : `${stock.name}: same share, a different price per issuer.`) : ""}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 22, borderTop: "1px solid #2A2638" }}>
          {shown.map((v) => (
            <div key={v.mint ?? v.symbol} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid #2A2638" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ width: 12, height: 12, borderRadius: 9999, background: colorOf(v.issuer), display: "flex" }} />
                <div style={{ fontSize: 28, width: 180 }}>{v.symbol}</div>
                <div style={{ fontSize: 24, color: "#A19CB8" }}>{v.issuer}</div>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 20 }}>
                <div style={{ fontSize: 22, color: "#A19CB8" }}>{gapWords(v.gapPct)}</div>
                <div style={{ fontSize: 30 }}>{v.priceUsd ? money(v.priceUsd) : "–"}</div>
              </div>
            </div>
          ))}
          {more > 0 && <div style={{ display: "flex", fontSize: 20, color: "#A19CB8", paddingTop: 10 }}>{es ? `y ${more} más` : `and ${more} more`}</div>}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", fontSize: 22 }}>
          <div style={{ display: "flex", color: "#14F195" }}>{es ? "¿Cuál te cuesta menos con tu monto?" : "Which one costs you less for your amount?"}</div>
          <div style={{ display: "flex", color: "#A19CB8" }}>{`tadashi.app/${es ? "es" : "en"}/s/${sym}`}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Shippori", data: font, weight: 700, style: "normal" }] },
  );
}
