export default function VerifyPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="text-slate-600">We sent you a sign-in link. It expires in 15 minutes.</p>
      {process.env.NODE_ENV !== "production" && !process.env.SMTP_URL && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-amber-900">
          Development mode: the link is printed in your terminal.
        </p>
      )}
    </>
  );
}
