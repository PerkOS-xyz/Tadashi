// Server errors in production are counted per hour (lib/health.ts) so the health check, and its GitHub alert, can see them.
import type { Instrumentation } from "next";

export function register() {}

export const onRequestError: Instrumentation.onRequestError = async (_err, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordServerError } = await import("@/lib/health");
  await recordServerError(context.routePath, context.routeType);
};
