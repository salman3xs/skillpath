/** A problem the person using the app can understand and act on. */
export class UserError extends Error {
  constructor(
    readonly code: "invalid_request" | "not_found" | "not_ready" | "rate_limited",
    message: string,
  ) {
    super(message);
    this.name = "UserError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids come from addresses and forms, so they are checked before reaching the database. */
export function requireId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new UserError("not_found", "That item does not exist.");
  }
  return value;
}
