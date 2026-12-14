import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { stockByTicker } from "@/lib/compare";
import { shortIssuer } from "@/lib/summary";

export const alt = "Tadashi: check a stock token on Solana before you buy";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The share card of a stock page: one fact worth passing on. How many tokens the stock has on Solana, which ones a normal
 * wallet can't buy, and in which ones the issuer can move the tokens out of a wallet. No prices: cents don't get shared.
 * Read from the mints (cached), so the card never waits for a quote. Facts only, no recommendation.
 * Note: the font is a subset (assets/fonts); keep to letters, digits, $ % . , : · – and Spanish accents.
 */
export default async function Image({ params }: { params: Promise<{ lang: string; ticker: string }> }) {
  await connection();
  const { lang, ticker } = await params;
  const es = lang === "es";
  const font = await readFile(join(process.cwd(), "assets/fonts/ShipporiMincho-Bold-subset.ttf"));
  const stock = stockByTicker(ticker);
  const sym = stock?.ticker ?? ticker.toUpperCase();
  const name = stock?.name ?? sym;
  const rows = await Promise.all(
    (stock?.versions ?? []).slice(0, 5).map(async (v) => ({ issuer: shortIssuer(v.issuer), c: await solanaRpc.controls(v.mint).catch(() => null) })),
  );
  const blocked = rows.filter((r) => r.c?.frozenByDefault || r.c?.paused).length;
  const n = stock?.versions.length ?? 0;
  const line = (r: (typeof rows)[number]) =>
    !r.c ? ""
      : r.c.frozenByDefault ? (es ? "no se puede comprar: solo wallets aprobadas" : "can't be bought: approved wallets only")
      : r.c.paused ? (es ? "no se puede comprar: transferencias en pausa" : "can't be bought: transfers paused")
      : r.c.canMoveAnyBalance ? (es ? "el emisor puede sacarlo de tu wallet" : "the issuer can move it out of your wallet")
      : (es ? "el emisor no puede sacarlo de tu wallet" : "the issuer can't move it out of your wallet");
  const stop = (r: (typeof rows)[number]) => Boolean(r.c?.frozenByDefault || r.c?.paused);
  const title = es ? `${name} en Solana: ${n} ${n === 1 ? "token" : "tokens"}.` : `${name} on Solana: ${n} ${n === 1 ? "token" : "tokens"}.`;
  const second = blocked ? (es ? "No todos se pueden comprar." : "Not all of them can be bought.") : (es ? "Mira qué puede hacer cada emisor." : "See what each issuer can do.");
  const when = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date()).replace(/[^\p{L}\p{N} .,:]/gu, " ");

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
          <div style={{ display: "flex", fontSize: 20, color: "#A19CB8" }}>{`${es ? "Revisado" : "Checked"} ${when} ET`}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
          <div style={{ display: "flex", fontSize: 56, lineHeight: 1.12 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 56, lineHeight: 1.12, color: blocked ? "#FF8A8A" : "#F2EFFB" }}>{second}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 26, borderTop: "1px solid #2A2638" }}>
          {rows.map((r) => (
            <div key={r.issuer} style={{ display: "flex", alignItems: "center", gap: 18, padding: "10px 0", borderBottom: "1px solid #2A2638" }}>
              <div style={{ width: 14, height: 14, borderRadius: 9999, background: stop(r) ? "#FF6B6B" : "#14F195", display: "flex" }} />
              <div style={{ display: "flex", fontSize: 30, width: 220 }}>{r.issuer}</div>
              <div style={{ display: "flex", fontSize: 25, color: stop(r) ? "#FF8A8A" : r.c?.canMoveAnyBalance ? "#F5B544" : "#A19CB8" }}>{line(r)}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", fontSize: 22 }}>
          <div style={{ display: "flex", color: "#14F195" }}>{es ? "Revisa antes de comprar" : "Check before you buy"}</div>
          <div style={{ display: "flex", color: "#A19CB8" }}>{`tadashi.app/${es ? "es" : "en"}/s/${sym}`}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Shippori", data: font, weight: 700, style: "normal" }] },
  );
}
