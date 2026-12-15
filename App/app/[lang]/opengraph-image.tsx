import { ImageResponse } from "next/og";
import { dict, isLang } from "@/lib/i18n";
import { HANDLES, OG, ogArt, ogFonts } from "@/lib/og";

export const alt = "Tadashi 正 · Stock Tokens · Built by PerkOS";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The default share card: the promise on the left, the background art on the right with Tadashi's 正 in its seal. */
export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  const t = dict(isLang(raw) ? raw : "en");
  const [fonts, art] = await Promise.all([ogFonts(), ogArt("card-bg")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: OG.ink, color: OG.paper, fontFamily: "Shippori" }}>
        { }
        <img src={art} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        {/* The seal on the art gets Tadashi's own mark. */}
        <div style={{ position: "absolute", left: 1001, top: 224, width: 100, height: 96, display: "flex", alignItems: "center", justifyContent: "center", color: OG.magenta, fontSize: 64, transform: "rotate(-8deg)" }}>正</div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px 110px", width: 760 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ width: 84, height: 84, borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945ff, #14f195)", color: OG.ink, fontSize: 56 }}>正</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 44 }}>Tadashi</div>
              <div style={{ fontSize: 24, color: OG.mute }}>{`${t.tagline} · ${t.builtBy}`}</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 62, lineHeight: 1.14 }}>{t.heroTitle}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", fontSize: 26, color: OG.green }}>tadashi.app</div>
            <div style={{ display: "flex", fontSize: 22, color: OG.mute, fontFamily: "Geist" }}>{HANDLES}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await fonts },
  );
}
