import { revokeApiToken } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { bearerToken } from "@/lib/api";

export async function POST(request: Request) {
  const token = bearerToken(request);
  if (token) await revokeApiToken(getDb(), token);
  return new Response(null, { status: 204 });
}
