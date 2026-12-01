// Gives a signed-in user access to the admin screen:
//   pnpm admin:grant someone@example.com
import { eq } from "drizzle-orm";
import { getDb, users } from "../src/index";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: pnpm admin:grant someone@example.com");
  process.exit(1);
}
const rows = await getDb()
  .update(users)
  .set({ role: "admin" })
  .where(eq(users.email, email))
  .returning({ id: users.id });
console.log(
  rows.length ? `${email} is now an admin.` : `No user ${email}. Sign in once first, then retry.`,
);
process.exit(rows.length ? 0 : 1);
