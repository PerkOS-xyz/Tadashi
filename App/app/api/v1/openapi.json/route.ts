import { openApiSpec } from "@/lib/api/openapi";

/** The API described for machines (OpenAPI 3.1). Public: no key needed to read what the API offers. */
export function GET() {
  return Response.json(openApiSpec(), { headers: { "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" } });
}
