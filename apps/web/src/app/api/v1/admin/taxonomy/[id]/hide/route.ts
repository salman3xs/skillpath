import { requireId } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { hideEntry } from "@skillpath/research";
import { z } from "zod";
import { requireBody, userRoute } from "@/lib/api";

const body = z.object({ kind: z.enum(["skill", "role"]) });

export const POST = userRoute<{ id: string }>(
  async ({ request, params }) => {
    const { kind } = await requireBody(request, body);
    await hideEntry(getDb(), kind, requireId(params.id));
  },
  { admin: true },
);
