import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
const { backupState } = await import("@/lib/health");

it("says when the copy of the backups on the other server stopped", () => {
  const now = Date.parse("2026-12-18T10:00:00Z");
  const at = (hours: number) => now / 1000 - hours * 3600;
  expect(backupState(at(6), now)).toEqual({ level: "ok", code: "ok", hours: 6 });
  expect(backupState(at(29), now).level).toBe("ok");
  expect(backupState(at(31), now)).toEqual({ level: "warn", code: "old-copy", hours: 31 });
  expect(backupState(0, now)).toEqual({ level: "warn", code: "never-copied" });
});
