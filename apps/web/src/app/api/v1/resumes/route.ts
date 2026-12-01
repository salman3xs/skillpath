import { getJobQueue, MAX_RESUME_BYTES, uploadResume, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { userRoute } from "@/lib/api";

/** Multipart form: `file`, and `keepText=true` to keep the text read from it. */
export const POST = userRoute(async ({ request, user }) => {
  // Refused before reading, so an oversized body is never held in memory.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_RESUME_BYTES + 100_000) {
    throw new UserError("invalid_request", "That file is larger than 5 MB. Upload a smaller one.");
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    throw new UserError("invalid_request", "Choose a file to upload.");
  }
  const { id } = await uploadResume(
    { db: getDb(), queue: await getJobQueue() },
    user.id,
    { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
    form!.get("keepText") === "true",
  );
  return Response.json({ id }, { status: 202 });
});
