import { describe, expect, it } from "vitest";
import { ISSUER_FACTS, issuerFacts } from "@/lib/issuers";
import { LANGS } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

// "What do you actually own?": every issuer Tadashi reads has the same five answers, in every language, with sources.
describe("the issuer fact sheets (lib/issuers.ts)", () => {
  it("covers every issuer in the registry, in every language, with official https sources", () => {
    const issuers = new Set(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.issuer)));
    for (const i of issuers) expect(issuerFacts(i), i).not.toBeNull();
    for (const f of ISSUER_FACTS) {
      for (const k of ["what", "vote", "dividends", "exit", "who"] as const) for (const l of LANGS) expect(f[k][l].length, `${f.issuer} ${k} ${l}`).toBeGreaterThan(5);
      expect(f.sources.length).toBeGreaterThan(0);
      for (const s of f.sources) expect(s.href).toMatch(/^https:\/\//);
    }
  });

  it("gives no advice and ranks no one", () => {
    const all = JSON.stringify(ISSUER_FACTS).toLowerCase();
    for (const w of ["recommend", "recomend", "best", "mejor", "melhor", "safe", "seguro", "guarantee", "garantiz"]) expect(all).not.toContain(w);
  });
});
