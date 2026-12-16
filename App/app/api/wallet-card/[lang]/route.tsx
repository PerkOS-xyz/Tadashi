import { ogResponse } from "@/lib/og-font-ja";
import { connection } from "next/server";
import { getHoldings, isSolanaAddress } from "@/lib/holdings";
import { isLang, type Lang } from "@/lib/i18n";
import { HANDLES, OG, ogArt, ogFonts } from "@/lib/og";
import { ration, within } from "@/lib/rate";
import { pick, shortIssuer } from "@/lib/summary";

/**
 * The state of a wallet as a story image (1080×1920), to share from the phone. It shows which stock tokens the wallet
 * holds and what each issuer can do with them. No amounts, no address: what someone holds stays theirs.
 */
export async function GET(req: Request, { params }: RouteContext<"/api/wallet-card/[lang]">) {
  await connection();
  const { lang: raw } = await params;
  const lang: Lang = isLang(raw) ? raw : "en";
  const owner = new URL(req.url).searchParams.get("owner") ?? "";
  if (!isSolanaAddress(owner)) return Response.json({ error: "invalid address" }, { status: 400 });
  if (!(await within(req, "wallet-card", 12))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("wallet-reads", 120))) return Response.json({ error: "busy, try again in a minute" }, { status: 503 });
  const [fonts, art, data] = await Promise.all([ogFonts(), ogArt("story-bg"), getHoldings(owner, new Date()).catch(() => null)]);
  if (!data) return Response.json({ error: "wallet not read" }, { status: 502 });

  const rows = data.holdings.slice(0, 4).map((h) => ({
    key: h.mint,
    name: `${h.symbol} · ${shortIssuer(h.issuer)}`,
    stop: h.paused === true,
    move: Boolean(h.powers?.move),
    line: h.paused ? pick(lang, "transfers paused right now", "transferencias en pausa ahora", "transferências pausadas agora", "現在、送金は一時停止中です")
      : !h.powers ? pick(lang, "rules not read right now", "reglas no leídas ahora", "regras não lidas agora", "今はルールを読み取れていません")
      : h.powers.move ? pick(lang, "the issuer can move it out of the wallet", "el emisor puede sacarlo de la wallet", "o emissor pode tirá-lo da carteira", "発行体はウォレットから移動できます")
      : pick(lang, "the issuer can't move it out of the wallet", "el emisor no puede sacarlo de la wallet", "o emissor não pode tirá-lo da carteira", "発行体はウォレットから移動できません"),
  }));
  const more = data.holdings.length - rows.length;
  const n = data.holdings.length;
  const k = data.holdings.filter((h) => h.powers?.move).length;
  const title = pick(lang, "I checked the tokenized stocks in my wallet.", "Revisé las acciones tokenizadas de mi wallet.", "Verifiquei as ações tokenizadas da minha carteira.", "ウォレット内のトークン化株式を確認しました。");
  const second = !n ? pick(lang, "None yet.", "Ninguna por ahora.", "Nenhuma por enquanto.", "まだありません。")
    : k ? pick(lang, `On ${k} of ${n}, the issuer can move them out.`, `En ${k} de ${n}, el emisor puede sacarlas.`, `Em ${k} de ${n}, o emissor pode tirá-las.`, `${n}種類のうち${k}種類は、発行体が移動できます。`)
    : pick(lang, `On none of ${n} can the issuer move them out.`, `En ninguna de ${n}, el emisor puede sacarlas.`, `Em nenhuma das ${n} o emissor pode tirá-las.`, `${n}種類のどれも、発行体は移動できません。`);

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

        <div style={{ display: "flex", flexDirection: "column", marginTop: 48, flexShrink: 0 }}>
          <div style={{ display: "flex", fontSize: 52, lineHeight: 1.12 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 52, lineHeight: 1.12, color: k ? OG.warn : OG.paper }}>{second}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, borderTop: `2px solid ${OG.line}`, flexShrink: 0 }}>
          {rows.map((r) => (
            <div key={r.key} style={{ display: "flex", flexDirection: "column", padding: "10px 0", borderBottom: `2px solid ${OG.line}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <div style={{ width: 20, height: 20, borderRadius: 9999, background: r.stop ? "#FF6B6B" : r.move ? OG.warn : OG.green, display: "flex" }} />
                <div style={{ display: "flex", fontSize: 34, fontFamily: "Geist" }}>{r.name}</div>
              </div>
              <div style={{ display: "flex", fontSize: 26, marginLeft: 40, marginTop: 2, color: r.stop ? OG.stop : r.move ? OG.warn : OG.mute }}>{r.line}</div>
            </div>
          ))}
          {more > 0 && <div style={{ display: "flex", fontSize: 28, color: OG.mute, padding: "12px 0" }}>{pick(lang, `and ${more} more`, `y ${more} más`, `e mais ${more}`, `ほか${more}種類`)}</div>}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", gap: 8, paddingTop: 28, flexShrink: 0 }}>
          <div style={{ display: "flex", fontSize: 32, color: OG.mute }}>{pick(lang, "Check yours, nothing to connect:", "Revisa la tuya, sin conectar nada:", "Verifique a sua, sem conectar nada:", "接続不要で、あなたのウォレットも確認できます：")}</div>
          <div style={{ display: "flex", fontSize: 46, color: OG.green, fontFamily: "Geist" }}>{`tadashi.app/${lang}/app`}</div>
          <div style={{ display: "flex", fontSize: 30, color: OG.paper, fontFamily: "Geist", marginTop: 14 }}>{HANDLES}</div>
          <div style={{ display: "flex", fontSize: 24, color: OG.mute, marginTop: 6 }}>{pick(lang, "No amounts, no address. Not investment advice.", "Sin montos ni dirección. No es consejo de inversión.", "Sem valores nem endereço. Não é recomendação de investimento.", "金額とアドレスは表示しません。投資助言ではありません。")}</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts, headers: { "cache-control": "private, no-store" } },
  );
}
