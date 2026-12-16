"use client";
// WebMCP: the page's own tools for an AI agent browsing Tadashi (document.modelContext / navigator.modelContext,
// where the browser offers it). They only read the page or move to another one; nothing is bought or signed.
import { useEffect } from "react";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
  annotations?: Record<string, unknown>;
}
interface ModelContext { registerTool: (tool: ToolDef, options?: { signal?: AbortSignal }) => Promise<unknown> | unknown }

const text = (t: string) => ({ content: [{ type: "text", text: t }] });

export function WebMcp({ lang }: { lang: string }) {
  useEffect(() => {
    const ctx = ((document as unknown as { modelContext?: ModelContext }).modelContext ??
      (navigator as unknown as { modelContext?: ModelContext }).modelContext) as ModelContext | undefined;
    if (!ctx?.registerTool) return;
    const abort = new AbortController();
    const tools: ToolDef[] = [
      {
        name: "tadashi_list_stocks",
        description: "The stocks Tadashi checks on Solana, with their tokens (symbol, issuer, mint).",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: async () => text(JSON.stringify(SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, name: s.name, tokens: s.versions.map((v) => ({ symbol: v.symbol, issuer: v.issuer, mint: v.mint })) })))),
      },
      {
        name: "tadashi_open_check",
        description: "Open Tadashi's check for a stock and an amount in USD: which tokens a normal wallet can buy, what the issuer can do, and the price vs the estimated close.",
        inputSchema: {
          type: "object",
          properties: {
            ticker: { type: "string", enum: SOLANA_STOCKS.map((s) => s.ticker) },
            amount: { type: "number", minimum: 1, maximum: 100000, description: "US dollars (default 500)" },
          },
          required: ["ticker"],
        },
        execute: async (input) => {
          const ticker = String(input.ticker ?? "").toUpperCase();
          if (!SOLANA_STOCKS.some((s) => s.ticker === ticker)) return text(`Tadashi doesn't cover ${ticker}.`);
          const url = `/${lang}/s/${ticker}?amount=${Math.round(Number(input.amount) || 500)}`;
          window.location.assign(url);
          return text(`Opening ${url}. Then call tadashi_read_page to read the answer.`);
        },
      },
      {
        name: "tadashi_read_page",
        description: "Read the current Tadashi page as text (on a stock page: the answer and its three facts).",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: async () => text(`${document.title}\n${location.href}\n\n${(document.querySelector("main")?.innerText ?? "").slice(0, 6000)}`),
      },
    ];
    for (const tool of tools) {
      try { void Promise.resolve(ctx.registerTool(tool, { signal: abort.signal })).catch(() => {}); } catch { /* an older shape of the API */ }
    }
    return () => abort.abort();
  }, [lang]);
  return null;
}
