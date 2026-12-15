// A change in a token's rules, said in one plain sentence (EN, ES, PT, JA). Pure.
import type { MintChange } from "@/lib/mint-watch";

import type { Lang } from "@/lib/i18n";
const pct = (lang: Lang, m: number | null) => {
  const v = ((m ?? 1) - 1) * 100;
  return `${v > 0.005 ? "+" : ""}${v.toLocaleString(lang === "es" ? "es" : lang === "pt" ? "pt-BR" : lang === "ja" ? "ja-JP" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
};

const PT: Record<Exclude<MintChange["field"], "multiplier">, [string, string]> = {
  paused: ["as transferências foram pausadas", "as transferências não estão mais pausadas"],
  frozenByDefault: ["carteiras novas agora começam congeladas: só carteiras aprovadas", "carteiras novas não começam mais congeladas"],
  move: ["o emissor agora pode tirar os tokens de qualquer carteira", "o emissor não pode mais tirar os tokens das carteiras"],
  freeze: ["o emissor agora pode congelar os tokens", "o emissor não pode mais congelar os tokens"],
  pause: ["o emissor agora pode pausar as transferências", "o emissor não pode mais pausar as transferências"],
  hook: ["agora roda uma regra em cada transferência (transfer hook)", "a regra nas transferências (transfer hook) foi desligada"],
};

const JA: Record<Exclude<MintChange["field"], "multiplier">, [string, string]> = {
  paused: ["送金が一時停止されました", "送金の一時停止が解除されました"],
  frozenByDefault: ["新しいウォレットは凍結された状態から始まるようになりました：承認済みウォレットのみ", "新しいウォレットは凍結された状態から始まらなくなりました"],
  move: ["発行体がどのウォレットからもトークンを移動できるようになりました", "発行体はウォレットからトークンを移動できなくなりました"],
  freeze: ["発行体がトークンを凍結できるようになりました", "発行体はトークンを凍結できなくなりました"],
  pause: ["発行体が送金を一時停止できるようになりました", "発行体は送金を一時停止できなくなりました"],
  hook: ["送金のたびにルールが実行されるようになりました（transfer hook）", "送金時のルール（transfer hook）が無効になりました"],
};

export function mintChangeText(lang: Lang, c: MintChange): string {
  if (lang === "ja") {
    if (c.field === "multiplier") return `発行体が残高を調整しました：トークンの発行以来の調整が${pct(lang, c.from as number | null)}から${pct(lang, c.to as number | null)}になりました`;
    return JA[c.field][c.to === true ? 0 : 1];
  }
  if (lang === "pt") {
    if (c.field === "multiplier") return `o emissor ajustou os saldos: de ${pct(lang, c.from as number | null)} para ${pct(lang, c.to as number | null)} desde o lançamento do token`;
    return PT[c.field][c.to === true ? 0 : 1];
  }
  const es = lang === "es";
  const on = c.to === true;
  switch (c.field) {
    case "paused": return es ? (on ? "las transferencias quedaron en pausa" : "las transferencias ya no están en pausa") : (on ? "transfers were paused" : "transfers are no longer paused");
    case "frozenByDefault": return es ? (on ? "las wallets nuevas empiezan congeladas: solo wallets aprobadas" : "las wallets nuevas ya no empiezan congeladas") : (on ? "new holders now start frozen: approved wallets only" : "new holders no longer start frozen");
    case "move": return es ? (on ? "el emisor ahora puede sacar los tokens de cualquier wallet" : "el emisor ya no puede sacar los tokens de las wallets") : (on ? "the issuer can now move tokens out of any wallet" : "the issuer can no longer move tokens out of wallets");
    case "freeze": return es ? (on ? "el emisor ahora puede congelar los tokens" : "el emisor ya no puede congelar los tokens") : (on ? "the issuer can now freeze tokens" : "the issuer can no longer freeze tokens");
    case "pause": return es ? (on ? "el emisor ahora puede pausar las transferencias" : "el emisor ya no puede pausar las transferencias") : (on ? "the issuer can now pause transfers" : "the issuer can no longer pause transfers");
    case "hook": return es ? (on ? "ahora corre una regla en cada transferencia (transfer hook)" : "se apagó la regla en las transferencias (transfer hook)") : (on ? "a rule now runs on every transfer (transfer hook)" : "the rule on transfers (transfer hook) was turned off");
    case "multiplier": return es ? `el emisor ajustó los saldos: de ${pct(lang, c.from as number | null)} a ${pct(lang, c.to as number | null)} desde que salió el token` : `the issuer adjusted balances: from ${pct(lang, c.from as number | null)} to ${pct(lang, c.to as number | null)} since launch`;
  }
}

/** A change raises a restriction (worth a warning colour) when it adds a power or a block. Adjustments do not. */
export const isRestriction = (c: MintChange) => c.field !== "multiplier" && c.to === true;
