import { requireId } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { mergeEntries } from "@skillpath/research";
import { z } from "zod";
import { requireBody, userRoute } from "@/lib/api";

const body = z.object({ kind: z.enum(["skill", "role"]), intoId: z.uuid() });

export const POST = userRoute<{ id: string }>(
  async ({ request, params }) => {
    const { kind, intoId } = await requireBody(request, body);
    await mergeEntries(getDb(), kind, requireId(params.id), intoId);
  },
  { admin: true },
);
