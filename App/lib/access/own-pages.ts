// The data routes behind Tadashi's own pages. They feed the website and part of what they carry comes from sources that
// can't be resold, so they answer Tadashi's pages only; a program is sent to the API that covers the same question, where
// it uses its key or pays per call. A browser writes Sec-Fetch-Site by itself, and no web page can change it. A program
// can: then it gets what any visitor sees, from the same shared copy, and costs nothing more.

const fromOwnPages = (h: Headers) => {
  const site = h.get("sec-fetch-site");
  if (site) return site === "same-origin";
  // Old browsers don't send it.
  try { return new URL(h.get("referer") ?? "").host === h.get("host"); } catch { return false; }
};

/** Null for Tadashi's own pages. For anyone else, the way to the API: `paid` is the same question there, if it has one. */
export function ownPagesOnly(req: Request, paid: string | null): Response | null {
  if (fromOwnPages(req.headers)) return null;
  const headers = { "cache-control": "no-store", vary: "Sec-Fetch-Site" };
  if (paid) return new Response(null, { status: 307, headers: { ...headers, location: paid } });
  return Response.json({ error: { code: "website-only", message: "This feeds Tadashi's own pages. Programs use the API: https://www.tadashi.app/en/developers" } }, { status: 403, headers });
}

/** The shared cache may keep an answer only under the header that let it out. */
export const ownHeaders = (req: Request, cacheControl: string): Record<string, string> => ({
  "cache-control": req.headers.get("sec-fetch-site") ? cacheControl : "private, no-store",
  vary: "Sec-Fetch-Site",
});
