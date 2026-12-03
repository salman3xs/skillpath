import { describe, expect, test } from "vitest";
import { countStreak } from "./progress";

const at = (day: string, hour = 6) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);

describe("streak", () => {
  test("counts days in a row, and today may still be empty", () => {
    const done = [at("2026-01-03"), at("2026-01-04"), at("2026-01-05"), at("2026-01-05", 9)];
    expect(countStreak(done, "2026-01-05", "UTC")).toBe(3);
    expect(countStreak(done, "2026-01-06", "UTC")).toBe(3);
  });
  test("one missed day in seven is forgiven", () => {
    expect(countStreak([at("2026-01-03"), at("2026-01-05")], "2026-01-05", "UTC")).toBe(2);
    expect(countStreak([at("2026-01-03")], "2026-01-05", "UTC")).toBe(1);
    const twice = [at("2026-01-01"), at("2026-01-03"), at("2026-01-05")];
    expect(countStreak(twice, "2026-01-05", "UTC")).toBe(2);
  });
  test("two missed days end it", () => {
    expect(countStreak([at("2026-01-02"), at("2026-01-05")], "2026-01-05", "UTC")).toBe(1);
    expect(countStreak([at("2026-01-02")], "2026-01-05", "UTC")).toBe(0);
    expect(countStreak([], "2026-01-06", "UTC")).toBe(0);
  });
  test("days follow the user's time zone", () => {
    // 20:00 UTC is already the next morning in India.
    expect(countStreak([at("2026-01-04", 20)], "2026-01-05", "Asia/Kolkata")).toBe(1);
  });
});
