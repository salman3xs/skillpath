export default function VerifyPage() {
  return (
    <>
      <h1 className="title">Check your email</h1>
      <p className="lead">We sent you a sign-in link. It expires in 15 minutes.</p>
      {process.env.NODE_ENV !== "production" && !process.env.SMTP_URL && (
        <p className="note">
          Development mode: the link is printed in your terminal.
        </p>
      )}
    </>
  );
}
