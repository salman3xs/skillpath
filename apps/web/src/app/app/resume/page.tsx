import { getJobQueue, uploadResume, UserError } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/lib/client";
import { requireUser } from "@/lib/session";
import { button, ErrorNote, field } from "@/lib/ui";

async function upload(form: FormData) {
  "use server";
  const user = await requireUser();
  const file = form.get("file");
  let id: string;
  try {
    if (!(file instanceof File)) throw new UserError("invalid_request", "Choose a file to upload.");
    ({ id } = await uploadResume(
      { db: getDb(), queue: await getJobQueue() },
      user.id,
      { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
      form.get("keepText") === "on",
    ));
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    redirect(`/app/resume?error=${encodeURIComponent(error.message)}`);
  }
  redirect(`/app/resume/${id}`);
}

export default async function ResumePage({ searchParams }: PageProps<"/app/resume">) {
  await requireUser();
  const { error } = await searchParams;

  return (
    <>
      <h1 className="text-2xl font-semibold">Upload your resume</h1>
      <p className="text-slate-600">
        We read it to find the skills you already have. You check them before anything else happens.
      </p>
      <ErrorNote message={error} />
      <form action={upload} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="file" className="text-sm font-medium">
            PDF or Word (.docx), up to 5 MB
          </label>
          <input
            id="file"
            name="file"
            type="file"
            accept=".pdf,.docx"
            required
            className={field}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="keepText" className="mt-1" />
          <span>Keep the text of my resume on this server. The file itself is always deleted.</span>
        </label>
        <p className="text-sm text-slate-600">
          The text is sent to an AI model to find your skills. We first try to remove your name,
          email, phone number and address, but check that you are happy to share what remains.
        </p>
        <SubmitButton pending="Uploading…" className={button}>
          Upload
        </SubmitButton>
      </form>
    </>
  );
}
