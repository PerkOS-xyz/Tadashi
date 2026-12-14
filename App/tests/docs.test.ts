import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL, DOC_SLUGS, docHref, getDoc, isDocSlug, type Doc } from "@/lib/content/docs";

const LANGS = ["en", "es"] as const;
const text = (d: Doc) =>
  [d.metaTitle, d.metaDesc, d.kicker, d.title, d.lead, d.updated ?? "", d.cta?.label ?? "", ...d.sections.flatMap((s) => [s.title, ...(s.body ?? []), ...(s.list ?? []), s.quote ?? "", s.note ?? "", s.link?.label ?? "", ...(s.items ?? []).flatMap((i) => [i.term, i.body, i.link?.label ?? ""])])].join("\n");
const links = (d: Doc) => [d.cta, ...d.sections.flatMap((s) => [s.link, ...(s.items ?? []).map((i) => i.link)])].filter((l) => l !== undefined);

describe("the long pages: How it works, Contact, Terms (lib/content/docs.ts)", () => {
  it("both languages have the same sections, in the same order and with the same shape", () => {
    for (const slug of DOC_SLUGS) {
      const en = getDoc(slug, "en", "0.5%");
      const es = getDoc(slug, "es", "0.5%");
      expect(es.sections.map((s) => s.id)).toEqual(en.sections.map((s) => s.id));
      en.sections.forEach((s, i) => {
        const o = es.sections[i];
        expect([o.body?.length, o.items?.length, o.list?.length, Boolean(o.quote), Boolean(o.note), o.link?.href]).toEqual([s.body?.length, s.items?.length, s.list?.length, Boolean(s.quote), Boolean(s.note), s.link?.href]);
        expect(o.items?.map((x) => x.link?.href)).toEqual(s.items?.map((x) => x.link?.href));
      });
    }
  });

  it("section ids are unique in a page, so the index links land on the right one", () => {
    for (const slug of DOC_SLUGS) {
      const ids = getDoc(slug, "en", "0.5%").sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("the buy fee shown is the one passed in, and no placeholder is left", () => {
    for (const lang of LANGS) {
      for (const slug of DOC_SLUGS) expect(text(getDoc(slug, lang, "0.7%"))).not.toContain("{fee}");
      for (const slug of ["how", "terms"] as const) {
        const t = text(getDoc(slug, lang, "0.7%"));
        expect(t).toContain("0.7%");
        expect(t).not.toContain("0.5%");
      }
    }
  });

  it("never words a trade as a bet and never calls a token the best, safe or recommended", () => {
    const banned = /\bbets?\b|\bbetting\b|apuesta|\bwinnings\b|ganancias|\bbest\b|\bmejor(es)? token|\bsafe(st)?\b|\bsegur[oa]s?\b|cheapest|más barat|we recommend|recomendamos|\$PERKOS|hackathon/i;
    for (const lang of LANGS) for (const slug of DOC_SLUGS) expect(text(getDoc(slug, lang, "0.5%"))).not.toMatch(banned);
  });

  it("says where buying is not available, in the terms and in How it works", () => {
    expect(text(getDoc("terms", "en", "0.5%"))).toMatch(/US persons[\s\S]*United Kingdom, Canada or Australia/);
    expect(text(getDoc("terms", "es", "0.5%"))).toMatch(/personas de EE\. UU\.[\s\S]*Reino Unido, Canadá o Australia/);
    expect(text(getDoc("how", "en", "0.5%"))).toContain("isn't available to US persons, or in the UK, Canada or Australia");
    expect(text(getDoc("how", "es", "0.5%"))).toContain("no está disponible para personas de EE. UU., ni en Reino Unido, Canadá o Australia");
    expect(text(getDoc("terms", "en", "0.5%"))).toContain("You must not use a VPN");
  });

  it("every link goes somewhere real: an app page, a full address or the contact email", () => {
    const APP_PATHS = /^\/(app|how|contact|terms|s\/[A-Z]+\?amount=\d+|r\/[0-9a-f]{12})$/;
    for (const lang of LANGS) {
      for (const slug of DOC_SLUGS) {
        for (const l of links(getDoc(slug, lang, "0.5%"))) {
          expect(l.label.length).toBeGreaterThan(2);
          if (l.href.startsWith("mailto:")) expect(l.href).toBe(`mailto:${CONTACT_EMAIL}`);
          else if (l.href.startsWith("http")) expect(l.href).toMatch(/^https:\/\/(x\.com|github\.com)\//);
          else expect(l.href).toMatch(APP_PATHS);
        }
      }
    }
  });

  it("in-app links get the language in front; full addresses are left alone", () => {
    expect(docHref("es", "/app")).toBe("/es/app");
    expect(docHref("en", "/s/NVDA?amount=500")).toBe("/en/s/NVDA?amount=500");
    expect(docHref("es", "https://x.com/PerkOS_Tadashi")).toBe("https://x.com/PerkOS_Tadashi");
    expect(docHref("es", `mailto:${CONTACT_EMAIL}`)).toBe(`mailto:${CONTACT_EMAIL}`);
  });

  it("only knows its three pages", () => {
    expect(DOC_SLUGS.every(isDocSlug)).toBe(true);
    expect(isDocSlug("privacy")).toBe(false);
  });
});
