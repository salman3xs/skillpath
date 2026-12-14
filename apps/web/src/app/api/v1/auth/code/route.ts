import { requestCodeBody } from "@skillpath/api-contract";
import { requestLoginCode, signInUnverified } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { errorResponse, readBody, requireSecret } from "@/lib/api";

// TODO(spec): also limit requests per client address before public launch.
export async function POST(request: Request) {
  const body = await readBody(request, requestCodeBody);
  if (!body) return errorResponse("invalid_request", "Enter a valid email address.");

  // With verification off nothing is sent: any six digits are then accepted.
  if (await signInUnverified({ db: getDb() }, body.email)) {
    return new Response(null, { status: 204 });
  }

  const result = await requestLoginCode(
    { db: getDb(), mailer: plugins.mailer, secret: requireSecret() },
    body.email,
  );
  if (result === "rate_limited") {
    return errorResponse("rate_limited", "Wait a little before asking for another code.");
  }
  return new Response(null, { status: 204 });
}
