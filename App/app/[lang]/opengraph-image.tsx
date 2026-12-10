import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { dict, isLang } from "@/lib/i18n";

export const alt = "Tadashi 正 · Stock Tokens · Built by PerkOS";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  const t = dict(isLang(raw) ? raw : "en");
  // Shippori Mincho Bold (SIL OFL 1.1), subset to the glyphs used here. License: assets/fonts/ShipporiMincho-OFL.txt
  const font = await readFile(join(process.cwd(), "assets/fonts/ShipporiMincho-Bold-subset.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b0a12", color: "#f2eff8", padding: 72, fontFamily: "Shippori" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945ff, #14f195)", color: "#0b0a12", fontSize: 64 }}>正</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 48 }}>Tadashi</div>
            <div style={{ fontSize: 26, color: "#a7a2b8" }}>{`${t.tagline} · ${t.builtBy}`}</div>
          </div>
        </div>
        <div style={{ fontSize: 64, lineHeight: 1.15, maxWidth: 1000 }}>{t.heroTitle}</div>
        <div style={{ fontSize: 26, color: "#a7a2b8" }}>tadashi.app</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Shippori", data: font, weight: 700, style: "normal" }] },
  );
}
