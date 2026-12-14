import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { redisReceipts } from "@/lib/stores/redis";
import { summaryFromReceipt, verdictText } from "@/lib/summary";

export const alt = "Tadashi receipt";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Body = Parameters<typeof summaryFromReceipt>[0] & { createdAt: string };

/** The share card of a receipt: what was checked, the one-sentence answer, a short fingerprint and Tadashi's stamp. No prices. */
export default async function Image({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const es = lang === "es";
  const font = await readFile(join(process.cwd(), "assets/fonts/ShipporiMincho-Bold-subset.ttf"));
  const r = /^[0-9a-f]{12}$/.test(id) ? await redisReceipts.load(id).catch(() => null) : null;
  const b = r?.body as unknown as Body | undefined;
  const title = b ? (es ? `${b.ticker} con $${b.amountUsd.toLocaleString("en-US")}` : `${b.ticker} for $${b.amountUsd.toLocaleString("en-US")}`) : "Tadashi";
  const line = b ? verdictText(es ? "es" : "en", summaryFromReceipt(b)) : "";
  const kind = es ? "Revisión sellada" : "Sealed check";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#08070D", color: "#F2EFFB", padding: 64, fontFamily: "Shippori", position: "relative" }}>
        <div style={{ position: "absolute", top: -120, right: -80, width: 520, height: 520, borderRadius: 9999, background: "rgba(220,31,255,0.18)", filter: "blur(80px)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945FF, #5FA4D6, #14F195)", color: "#08070D", fontSize: 48 }}>正</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34 }}>Tadashi</div>
            <div style={{ fontSize: 20, color: "#A19CB8" }}>{`${kind} ${r ? "#" + r.id : ""}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 60 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 32, lineHeight: 1.3, color: "#F2EFFB", maxWidth: 1040 }}>{line}</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 18, color: "#A19CB8" }}>SHA-256</div>
            <div style={{ fontSize: 22, color: "#DC1FFF" }}>{r ? r.root.slice(0, 16) : ""}</div>
            <div style={{ fontSize: 18, color: "#A19CB8" }}>{r?.meta?.requestedBy ? `tadashi.app · ${es ? "pedido por" : "requested by"} @${r.meta.requestedBy.handle}` : "tadashi.app"}</div>
          </div>
          <div style={{ width: 150, height: 150, border: "5px solid #DC1FFF", borderRadius: 18, transform: "rotate(-8deg)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#DC1FFF" }}>
            <div style={{ fontSize: 76, lineHeight: 1 }}>正</div>
            <div style={{ fontSize: r?.anchor?.network === "devnet" ? 13 : 16, letterSpacing: 2, textAlign: "center", display: "flex", justifyContent: "center", width: "100%" }}>{r?.anchor ? (r.anchor.network === "devnet" ? "SOLANA DEVNET" : "SOLANA") : "SHA-256"}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Shippori", data: font, weight: 700, style: "normal" }] },
  );
}
