import { expect, it } from "vitest";
import { select } from "../src/application/selection.js";

const table = { rules: Array.from({ length: 12 }, (_, i) =>
  ({ id: i, subject: "fn" + i, value: "keep", scope: "project" })) };
const profile = { recipient: "fixture", support: "configured", formats: ["json", "toon"], tokenizer: "o200k_base" };

it("uses comparable target counts only for a supported table", async () => {
  const result = await select(table, profile);
  expect(result.format).toBe("toon");
  expect(result.counts).toEqual({ json: 209, toon: 143 });
  expect((await select(table, { ...profile, formats: ["json"] })).format).toBe("json");
  expect((await select(table, { ...profile, tokenizer: undefined })).format).toBe("json");
  expect((await select(table, { ...profile, formats: ["markdown"] })).format).toBe("markdown");
  expect((await select({ a: [{ x: null }, { y: [1, 2] }] }, profile)).format).toBe("json");
  await expect(select(table, { ...profile, support: "guessed" })).rejects.toThrow();
  await expect(select(table, { ...profile, formats: ["toon"], tokenizer: undefined })).rejects.toThrow("UNSUPPORTED");
});
