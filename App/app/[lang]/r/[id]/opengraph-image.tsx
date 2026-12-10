import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { redisReceipts } from "@/lib/stores/redis";

export const alt = "Tadashi receipt";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

interface Body {
  ticker: string;
  amountUsd: number;
  createdAt: string;
  best: { symbol: string; issuer: string; costPerShareUsd: number } | null;
}

/** The share card of a receipt: what was checked, the lowest total, the fingerprint and Tadashi's stamp. */
export default async function Image({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  const es = lang === "es";
  const font = await readFile(join(process.cwd(), "assets/fonts/ShipporiMincho-Bold-subset.ttf"));
  const r = /^[0-9a-f]{12}$/.test(id) ? await redisReceipts.load(id).catch(() => null) : null;
  const b = r?.body as unknown as Body | undefined;
  const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const title = b ? (es ? `${b.ticker} con $${b.amountUsd.toLocaleString("en-US")}` : `${b.ticker} for $${b.amountUsd.toLocaleString("en-US")}`) : "Tadashi";
  const line = b?.best
    ? es
      ? `Menor precio total: ${b.best.symbol} (${b.best.issuer}), ${money(b.best.costPerShareUsd)} por acción`
      : `Lowest total: ${b.best.symbol} (${b.best.issuer}), ${money(b.best.costPerShareUsd)} per share`
    : "";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#08070D", color: "#F2EFFB", padding: 64, fontFamily: "Shippori", position: "relative" }}>
        <div style={{ position: "absolute", top: -120, right: -80, width: 520, height: 520, borderRadius: 9999, background: "rgba(220,31,255,0.18)", filter: "blur(80px)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #9945FF, #5FA4D6, #14F195)", color: "#08070D", fontSize: 48 }}>正</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34 }}>Tadashi</div>
            <div style={{ fontSize: 20, color: "#A19CB8" }}>{`${es ? "Recibo" : "Receipt"} ${r ? "#" + r.id : ""}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 68 }}>{title}</div>
          <div style={{ fontSize: 30, color: "#14F195" }}>{line}</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 18, color: "#A19CB8" }}>SHA-256</div>
            <div style={{ fontSize: 22, color: "#DC1FFF" }}>{r ? r.root.slice(0, 32) : ""}</div>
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
