import { type SignedIn, verifyCodeBody } from "@skillpath/api-contract";
import { createApiToken, signInUnverified, verifyLoginCode } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { errorResponse, readBody, requireSecret } from "@/lib/api";

export async function POST(request: Request) {
  const body = await readBody(request, verifyCodeBody);
  if (!body) return errorResponse("invalid_request", "Enter the 6-digit code.");

  const db = getDb();
  const user =
    (await signInUnverified({ db }, body.email)) ??
    (await verifyLoginCode({ db, secret: requireSecret() }, body.email, body.code));
  if (!user) {
    return errorResponse("invalid_code", "That code is wrong or has expired.");
  }

  const result: SignedIn = { token: await createApiToken(db, user.id), user };
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
