import { expect, it } from "vitest";
import { active } from "./auth";
it("keeps the public contract on either side of expiry", () => {
  expect(active(2, 1)).toBe(true);
  expect(active(1, 2)).toBe(false);
});
