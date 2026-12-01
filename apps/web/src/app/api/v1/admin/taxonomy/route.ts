import { listTaxonomy } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

export const GET = userRoute(
  async ({ request }) => {
    const kind = new URL(request.url).searchParams.get("kind") === "role" ? "role" : "skill";
    return { kind, entries: await listTaxonomy(getDb(), kind) };
  },
  { admin: true },
);
