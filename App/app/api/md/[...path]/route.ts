import { connection } from "next/server";
import { pageMarkdown } from "@/lib/agents/markdown";

/** A page as Markdown, for agents that ask for text/markdown (proxy.ts sends them here): /api/md/en/s/NVDA?amount=500 */
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  await connection();
  const q = new URL(req.url).searchParams;
  const path = `/${(await ctx.params).path.join("/")}`;
  const md = await pageMarkdown(path, q);
  if (md == null) return new Response("# Not found\n\nThis page has no Markdown version. Try https://www.tadashi.app/en\n", { status: 404, headers: { "content-type": "text/markdown; charset=utf-8", vary: "Accept" } });
  return new Response(md, {
    headers: { "content-type": "text/markdown; charset=utf-8", "x-markdown-tokens": String(Math.ceil(md.length / 4)), vary: "Accept", "cache-control": "public, max-age=30, s-maxage=30" },
  });
}
