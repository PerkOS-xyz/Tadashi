// Who holds the issuer's keys: for each power over a token (create new tokens, freeze, move out of any wallet, pause,
// adjust balances), what kind of holder Solana shows. One ordinary key, a Squads multisig (how many must approve, and
// any waiting time before a change runs), a program, or nobody. Pure: lib/key-holders-read.ts reads Solana.
import { createHash } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import type { KeyRole } from "@/lib/adapters/solana-rpc";
import type { Lang } from "@/lib/i18n";
import { pick } from "@/lib/summary";

export const SQUADS_V4 = "SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf";
/** Programs Tadashi can name. Anything else is "a program". */
export const KNOWN_PROGRAMS: Record<string, string> = {
  [SQUADS_V4]: "Squads",
  XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm: "Ondo",
  FewRXXTzV2WwigvTQNsVanhEmCM9wzfNvoT1divNtbVH: "Backpack",
};

export type Holder =
  | { kind: "none" }
  | { kind: "single-key"; address: string }
  | { kind: "multisig"; address: string; threshold: number | null; members: number | null; timeLockSeconds: number | null }
  | { kind: "program"; address: string; program: string | null }
  | { kind: "unread"; address: string };

/**
 * Whether 32 bytes are a point on the ed25519 curve (an address with a private key). Done here with @noble/curves v2
 * rather than PublicKey.isOnCurve: in the production bundle that one resolved to another version of the curve library
 * and called program-derived addresses single keys.
 */
export function onCurve(bytes: Uint8Array): boolean {
  try { ed25519.Point.fromBytes(bytes); return true; } catch { return false; }
}

export const ROLES: KeyRole[] = ["mint", "freeze", "move", "pause", "adjust"];

const MULTISIG_DISCRIMINATOR = createHash("sha256").update("account:Multisig").digest().subarray(0, 8);

/** A Squads v4 Multisig account: threshold, members and time lock. Null when the bytes are not one. */
export function parseSquadsMultisig(data: Uint8Array): { threshold: number; members: number; timeLockSeconds: number } | null {
  const b = Buffer.from(data);
  if (b.length < 100 || !b.subarray(0, 8).equals(MULTISIG_DISCRIMINATOR)) return null;
  // discriminator 8, create_key 32, config_authority 32, threshold u16, time_lock u32, transaction_index u64,
  // stale_transaction_index u64, rent_collector Option<Pubkey>, bump u8, members Vec<{ key, permissions }>.
  const threshold = b.readUInt16LE(72);
  const timeLockSeconds = b.readUInt32LE(74);
  let o = 78 + 16;
  o += 1 + (b[o] ? 32 : 0);
  o += 1;
  if (o + 4 > b.length) return null;
  const members = b.readUInt32LE(o);
  return members > 0 && members < 100 && threshold > 0 && threshold <= members ? { threshold, members, timeLockSeconds } : null;
}

const duration = (lang: Lang, s: number) => {
  const h = s / 3600;
  return h >= 1 ? pick(lang, `${+h.toFixed(1)} h`, `${+h.toFixed(1)} h`, `${+h.toFixed(1)} h`, `${+h.toFixed(1)}時間`) : pick(lang, `${Math.round(s / 60)} min`, `${Math.round(s / 60)} min`, `${Math.round(s / 60)} min`, `${Math.round(s / 60)}分`);
};

/** One holder in plain words. */
export function holderText(lang: Lang, h: Holder): string {
  switch (h.kind) {
    case "none": return pick(lang, "nobody", "nadie", "ninguém", "なし");
    case "single-key": return pick(lang, "one single key", "una sola llave", "uma única chave", "単一の鍵");
    case "multisig": {
      if (h.threshold == null || h.members == null) return pick(lang, "a Squads multisig", "una multifirma Squads", "uma multiassinatura Squads", "Squadsのマルチシグ");
      const wait = h.timeLockSeconds ? pick(lang, `, then a ${duration(lang, h.timeLockSeconds)} wait`, `, y luego una espera de ${duration(lang, h.timeLockSeconds)}`, `, e depois uma espera de ${duration(lang, h.timeLockSeconds)}`, `、その後${duration(lang, h.timeLockSeconds)}の待機`) : pick(lang, ", no wait", ", sin espera", ", sem espera", "、待機なし");
      return pick(lang, `a multisig: ${h.threshold} of ${h.members} must approve${wait}`, `una multifirma: deben aprobar ${h.threshold} de ${h.members}${wait}`, `uma multiassinatura: ${h.threshold} de ${h.members} precisam aprovar${wait}`, `マルチシグ：${h.members}人中${h.threshold}人の承認が必要${wait}`);
    }
    case "program": {
      const name = h.program ? KNOWN_PROGRAMS[h.program] : null;
      return name ? pick(lang, `${name}'s program`, `el programa de ${name}`, `o programa da ${name}`, `${name}のプログラム`) : pick(lang, "a program", "un programa", "um programa", "プログラム");
    }
    case "unread": return pick(lang, "not read right now", "no se pudo leer ahora", "não lido agora", "現在読み取れません");
  }
}

export const roleText = (lang: Lang, r: KeyRole) => ({
  mint: pick(lang, "Create new tokens", "Crear tokens nuevos", "Criar tokens novos", "新しいトークンの発行"),
  freeze: pick(lang, "Freeze", "Congelar", "Congelar", "凍結"),
  move: pick(lang, "Move tokens out of any wallet", "Sacar tokens de cualquier wallet", "Tirar tokens de qualquer carteira", "任意のウォレットからの移動"),
  pause: pick(lang, "Pause transfers", "Pausar transferencias", "Pausar transferências", "送金の一時停止"),
  adjust: pick(lang, "Adjust balances", "Ajustar saldos", "Ajustar saldos", "残高の調整"),
})[r];

/** The roles grouped by who holds them (same multisig rules or same program count as one), in role order: "Freeze, Pause transfers → a multisig: 3 of 4…". */
export function groupHolders(holders: Partial<Record<KeyRole, Holder>>): { roles: KeyRole[]; holder: Holder }[] {
  const out: { roles: KeyRole[]; holder: Holder; key: string }[] = [];
  for (const r of ROLES) {
    const h = holders[r];
    if (!h || h.kind === "none") continue;
    // Same rules, same line: one multisig's vaults, or one program's accounts. Single keys stay apart: two keys are two people.
    const key = h.kind === "unread" ? `unread:${r}`
      : h.kind === "multisig" && h.threshold != null ? `multisig:${h.threshold}/${h.members}/${h.timeLockSeconds}`
      : h.kind === "program" && h.program ? `program:${h.program}`
      : `${h.kind}:${h.address}`;
    const g = out.find((x) => x.key === key);
    if (g) g.roles.push(r); else out.push({ roles: [r], holder: h, key });
  }
  return out.map(({ roles, holder }) => ({ roles, holder }));
}
