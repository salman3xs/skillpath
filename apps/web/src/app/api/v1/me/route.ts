import { errorResponse, getApiUser } from "@/lib/api";

export async function GET(request: Request) {
  const user = await getApiUser(request);
  if (!user) return errorResponse("unauthorized", "Sign in to continue.");
  return Response.json(user, { headers: { "cache-control": "no-store" } });
}
