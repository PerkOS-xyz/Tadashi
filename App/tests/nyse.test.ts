import { describe, expect, it } from "vitest";
import { isTradingDay, marketState, nextOpen, nyDate, nyToUtc, overnightOpen } from "@/lib/market/nyse";

const at = (iso: string) => new Date(iso);

describe("NYSE calendar (lib/market/nyse.ts)", () => {
  it("converts New York time to UTC in winter and in summer", () => {
    expect(nyToUtc("2026-12-14", 9, 30).toISOString()).toBe("2026-12-14T14:30:00.000Z");
    expect(nyToUtc("2026-07-06", 9, 30).toISOString()).toBe("2026-07-06T13:30:00.000Z");
    expect(nyDate(at("2026-12-14T03:00:00Z"))).toBe("2026-12-13");
  });

  it("knows weekends and holidays", () => {
    expect(isTradingDay("2026-12-12")).toBe(false); // Saturday
    expect(isTradingDay("2026-12-14")).toBe(true); // Monday
    expect(isTradingDay("2026-12-25")).toBe(false); // Christmas
  });

  it("is open during the regular session and closed around it", () => {
    expect(marketState(at("2026-12-14T15:00:00Z")).status).toBe("open");
    expect(marketState(at("2026-12-14T14:29:00Z")).status).toBe("closed");
    expect(marketState(at("2026-12-14T21:00:00Z")).status).toBe("closed");
  });

  it("on a weekend, the last close is Friday 4:00 pm ET and the next open is Monday 9:30 am ET", () => {
    const sat = at("2026-12-12T15:00:00Z");
    expect(marketState(sat)).toEqual({ status: "closed", lastClose: at("2026-12-11T21:00:00Z") });
    expect(nextOpen(sat).toISOString()).toBe("2026-12-14T14:30:00.000Z");
  });

  it("uses the 1:00 pm ET close on early-close days and skips holidays", () => {
    const christmas = at("2026-12-25T15:00:00Z");
    expect(marketState(christmas).lastClose.toISOString()).toBe("2026-12-24T18:00:00.000Z");
    expect(nextOpen(christmas).toISOString()).toBe("2026-12-28T14:30:00.000Z");
  });

  it("overnight trading starts at 8:00 pm ET the evening before the next open", () => {
    expect(overnightOpen(at("2026-12-12T15:00:00Z"))?.toISOString()).toBe("2026-12-14T01:00:00.000Z"); // Sat → Sun 8 pm ET
    expect(overnightOpen(at("2026-12-14T05:00:00Z"))).toBeNull(); // Mon 0:00 ET: already under way
    expect(overnightOpen(at("2026-12-15T21:30:00Z"))?.toISOString()).toBe("2026-12-16T01:00:00.000Z"); // Tue 4:30 pm ET → Tue 8 pm ET
  });
});
