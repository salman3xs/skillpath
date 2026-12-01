import { describe, expect, it } from "vitest";
import { resolveApiUrl } from "./api-url";

describe("resolveApiUrl", () => {
  it("uses the development computer when nothing is configured", () => {
    expect(
      resolveApiUrl({ configured: "", devHost: "192.168.1.20:8081", isDev: true }),
    ).toBe("http://192.168.1.20:3000");
  });

  it("prefers the configured address", () => {
    expect(
      resolveApiUrl({ configured: "https://learn.example.com", devHost: "x:8081", isDev: true }),
    ).toBe("https://learn.example.com");
  });

  it("requires https in a release build", () => {
    expect(() =>
      resolveApiUrl({ configured: "http://learn.example.com", devHost: undefined, isDev: false }),
    ).toThrow("https");
    expect(() =>
      resolveApiUrl({ configured: undefined, devHost: undefined, isDev: false }),
    ).toThrow("EXPO_PUBLIC_API_URL");
  });
});
