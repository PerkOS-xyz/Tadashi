import { ogResponse } from "@/lib/og-font-ja";
import { connection } from "next/server";
import { stockByTicker } from "@/lib/compare";
import { isLang, type Lang } from "@/lib/i18n";
import { HANDLES, OG, ogArt, ogFonts, stockFacts } from "@/lib/og";
import { pick } from "@/lib/summary";

/**
 * A story image (1080×1920) of a stock's check, to share on Instagram (or any app that takes an image) from the phone's
 * share sheet. Drawn with HTML on the server at request time over Tadashi's background art. Facts only, no prices.
 * The bottom 200 px stay clear: Instagram puts its reply bar there.
 */
export async function GET(_req: Request, { params }: RouteContext<"/api/story/[lang]/[ticker]">) {
  await connection();
  const { lang: raw, ticker } = await params;
  if (!stockByTicker(ticker)) return Response.json({ error: "not covered" }, { status: 404 });
  const lang: Lang = isLang(raw) ? raw : "en";
  const [fonts, art, f] = await Promise.all([ogFonts(), ogArt("story-bg"), stockFacts(ticker, lang)]);
  const link = `tadashi.app/${lang}/s/${f.sym}`;

  return ogResponse(lang,
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", background: OG.ink, color: OG.paper, fontFamily: "Shippori", padding: "0 84px 200px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img tags */}
        <img src={art} width={1080} height={1920} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        <div style={{ position: "absolute", left: 671, top: 300, width: 127, height: 124, display: "flex", alignItems: "center", justifyContent: "center", color: OG.magenta, fontSize: 84, transform: "rotate(-8deg)" }}>正</div>

        <div style={{ display: "flex", alignItems: "center", gap: 22, marginTop: 620, flexShrink: 0 }}>
          <div style={{ width: 76, height: 76, borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945FF, #5FA4D6, #14F195)", color: OG.ink, fontSize: 52 }}>正</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 40 }}>Tadashi</div>
            <div style={{ fontSize: 26, color: OG.mute }}>{pick(lang, "Stock tokens on Solana", "Acciones tokenizadas en Solana", "Ações tokenizadas na Solana", "Solana上のトークン化株式")}</div>
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 30, color: OG.mute, marginTop: 40, flexShrink: 0 }}>{pick(lang, "I checked it before buying", "Lo revisé antes de comprar", "Verifiquei antes de comprar", "購入前に確認しました")}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 12, flexShrink: 0 }}>
          <div style={{ display: "flex", fontSize: 62, lineHeight: 1.12 }}>{f.title}</div>
          <div style={{ display: "flex", fontSize: 62, lineHeight: 1.12, color: f.blocked ? OG.stop : OG.paper }}>{f.second}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, borderTop: `2px solid ${OG.line}`, flexShrink: 0 }}>
          {f.rows.map((r) => (
            <div key={r.issuer} style={{ display: "flex", flexDirection: "column", padding: "12px 0", borderBottom: `2px solid ${OG.line}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <div style={{ width: 20, height: 20, borderRadius: 9999, background: r.stop ? "#FF6B6B" : OG.green, display: "flex" }} />
                <div style={{ display: "flex", fontSize: 38 }}>{r.issuer}</div>
              </div>
              <div style={{ display: "flex", fontSize: 28, marginLeft: 40, marginTop: 2, color: r.stop ? OG.stop : r.move ? OG.warn : OG.mute }}>{r.line}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", gap: 8, paddingTop: 28, flexShrink: 0 }}>
          <div style={{ display: "flex", fontSize: 32, color: OG.mute }}>{pick(lang, "Check yours before you buy:", "Revisa la tuya antes de comprar:", "Verifique a sua antes de comprar:", "購入前に、あなたも確認できます：")}</div>
          <div style={{ display: "flex", fontSize: 46, color: OG.green, fontFamily: "Geist" }}>{link}</div>
          <div style={{ display: "flex", fontSize: 30, color: OG.paper, fontFamily: "Geist", marginTop: 14 }}>{HANDLES}</div>
          <div style={{ display: "flex", fontSize: 24, color: OG.mute, marginTop: 6 }}>{pick(lang, `Checked ${f.when} ET. Not investment advice.`, `Revisado ${f.when} ET. No es consejo de inversión.`, `Verificado em ${f.when} ET. Não é recomendação de investimento.`, `米国東部時間 ${f.when} に確認しました。投資助言ではありません。`)}</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts, headers: { "cache-control": "public, max-age=300, s-maxage=300" } },
  );
}
