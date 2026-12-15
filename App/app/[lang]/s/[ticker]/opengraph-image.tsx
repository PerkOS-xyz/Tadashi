import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { OG, ogArt, ogFonts, stockFacts } from "@/lib/og";

export const alt = "Tadashi: check a stock token on Solana before you buy";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The share card of a stock page: one fact worth passing on. How many tokens the stock has on Solana, which ones a normal
 * wallet can't buy, and in which ones the issuer can move the tokens out of a wallet. No prices: cents don't get shared.
 * Read from the mints (cached), so the card never waits for a quote. Facts only, no recommendation.
 * Note: the main font is a subset (assets/fonts); Geist covers what it lacks.
 */
export default async function Image({ params }: { params: Promise<{ lang: string; ticker: string }> }) {
  await connection();
  const { lang, ticker } = await params;
  const es = lang === "es";
  const [fonts, art, f] = await Promise.all([ogFonts(), ogArt("card-bg"), stockFacts(ticker, es)]);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: OG.ink, color: OG.paper, padding: "44px 64px 40px", fontFamily: "Shippori", position: "relative" }}>
        {/* The art, quieted behind the facts: they have to read first. */}
        { }
        <img src={art} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0, opacity: 0.55 }} alt="" />
        <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, rgba(8,7,13,0.96) 0%, rgba(8,7,13,0.9) 55%, rgba(8,7,13,0.55) 100%)" }} />

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945FF, #5FA4D6, #14F195)", color: OG.ink, fontSize: 40 }}>正</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 30 }}>Tadashi</div>
              <div style={{ fontSize: 18, color: OG.mute }}>{es ? "Acciones tokenizadas en Solana" : "Stock tokens on Solana"}</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 20, color: OG.mute }}>{`${es ? "Revisado" : "Checked"} ${f.when} ET`}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
          <div style={{ display: "flex", fontSize: 56, lineHeight: 1.12 }}>{f.title}</div>
          <div style={{ display: "flex", fontSize: 56, lineHeight: 1.12, color: f.blocked ? OG.stop : OG.paper }}>{f.second}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 26, borderTop: `1px solid ${OG.line}` }}>
          {f.rows.map((r) => (
            <div key={r.issuer} style={{ display: "flex", alignItems: "center", gap: 18, padding: "10px 0", borderBottom: `1px solid ${OG.line}` }}>
              <div style={{ width: 14, height: 14, borderRadius: 9999, background: r.stop ? "#FF6B6B" : OG.green, display: "flex" }} />
              <div style={{ display: "flex", fontSize: 30, width: 220 }}>{r.issuer}</div>
              <div style={{ display: "flex", fontSize: 25, color: r.stop ? OG.stop : r.move ? OG.warn : OG.mute }}>{r.line}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", fontSize: 22 }}>
          <div style={{ display: "flex", color: OG.green }}>{es ? "Revisa antes de comprar" : "Check before you buy"}</div>
          <div style={{ display: "flex", color: OG.mute, fontFamily: "Geist" }}>{`tadashi.app/${es ? "es" : "en"}/s/${f.sym} · @PerkOS_Tadashi`}</div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
