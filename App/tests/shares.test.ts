import { describe, expect, it } from "vitest";
import { dict, dividendsAddedPct } from "@/lib/i18n";
import { tracksOf } from "@/lib/api/check";

// "1 token = 1 share", and the dividends an issuer has added to balances, read from the mint's multiplier.
describe("how much of the stock one token is", () => {
  it("says how much dividends have added to balances, in each language", () => {
    expect(dividendsAddedPct("en", 1.0028331738)).toBe("0.28%");
    expect(dividendsAddedPct("es", 1.0028331738)).toBe("0,28%");
    expect(dividendsAddedPct("en", 1.0094730727)).toBe("0.95%");
  });

  it("says nothing when there is no multiplier, or nothing added yet", () => {
    for (const m of [null, undefined, 0, 1, 1.00004]) expect(dividendsAddedPct("en", m)).toBeNull();
  });

  it("writes the line in plain words", () => {
    expect(dict("es").oneShare("NVDA")).toBe("1 token sigue el precio de 1 acción de NVDA. No es la acción en sí.");
    expect(dict("en").oneShare("NVDA")).toBe("1 token tracks the price of 1 NVDA share. It is not the share itself.");
    expect(dict("es").dividendsAdded("0,28%")).toBe("El emisor ajustó los saldos +0,28% desde que salió el token (dividendos reinvertidos u otros ajustes)");
    expect(dict("en").dividendsAdded("0.28%")).toBe("The issuer has adjusted balances +0.28% since the token launched (reinvested dividends or other adjustments)");
  });

  it("gives the API one share per token and the multiplier read on the mint", () => {
    const base = { mint: "m", frozenByDefault: false, paused: false, canFreeze: true, canMoveAnyBalance: true, canPause: true, transferHookActive: false };
    expect(tracksOf({ ...base, balanceMultiplier: 1.0028 })).toEqual({ sharesPerToken: 1, balanceMultiplier: 1.0028 });
    expect(tracksOf(base)).toEqual({ sharesPerToken: 1, balanceMultiplier: null });
    expect(tracksOf(null)).toEqual({ sharesPerToken: 1, balanceMultiplier: null });
  });
});
