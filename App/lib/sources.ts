import "server-only";
// The adapters this deployment can use, by name, so cached functions can take a plain string.
import { coingecko } from "@/lib/adapters/coingecko";
import type { TokenizedStockSource } from "@/lib/core/types";

export const STOCK_SOURCES: Record<string, TokenizedStockSource> = { coingecko };
