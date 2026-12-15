import "server-only";
import { ImageResponse } from "next/og";
// Japanese glyphs for the share images. The bundled Shippori subset only has Latin letters, and the full Japanese
// font is several megabytes, so each image asks Google Fonts for Shippori Mincho Bold cut to the characters it draws
// (SIL OFL 1.1, the same font the site uses). If Google doesn't answer, the image is still drawn, without them.

const cache = new Map<string, Promise<ArrayBuffer | null>>();

async function load(chars: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@700&text=${encodeURIComponent(chars)}`, { signal: AbortSignal.timeout(4000) })).text();
    const url = /src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/.exec(css)?.[1];
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** The font entry for next/og, or nothing: pass every string the image draws. */
export async function jaFonts(...texts: string[]) {
  const chars = [...new Set([...texts.join("")].filter((c) => c.charCodeAt(0) > 0x2e7f))].sort().join("");
  if (!chars) return [];
  if (!cache.has(chars)) {
    if (cache.size > 200) cache.clear();
    // A failed load is not kept: the next image asks again.
    cache.set(chars, load(chars).then((d) => { if (!d) cache.delete(chars); return d; }));
  }
  const data = await cache.get(chars)!;
  return data ? [{ name: "Shippori JA", data, weight: 700 as const, style: "normal" as const }] : [];
}

/** Every string an image's element tree draws. */
function textOf(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && "props" in node) return textOf((node as { props?: { children?: unknown } }).props?.children);
  return "";
}

/** next/og's ImageResponse, with the Japanese glyphs the element needs when the image is in Japanese. */
export async function ogResponse(lang: string, element: React.ReactElement, options: ConstructorParameters<typeof ImageResponse>[1] = {}) {
  const extra = lang === "ja" ? await jaFonts(textOf(element)) : [];
  return new ImageResponse(element, { ...options, fonts: [...(options?.fonts ?? []), ...extra] });
}
