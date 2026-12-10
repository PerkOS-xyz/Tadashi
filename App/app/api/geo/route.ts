import { connection } from "next/server";
import { buyBlocked, countryOf } from "@/lib/geo";

export async function GET(req: Request) {
  await connection();
  const country = countryOf(req.headers);
  return Response.json({ country, buyBlocked: buyBlocked(country) }, { headers: { "cache-control": "no-store" } });
}
