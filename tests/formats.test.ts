import { expect, it } from "vitest";
import { render, verify, type Format } from "../src/adapters/formats.js";

const data = {
  rules: [{ id: 1, subject: "parse", value: null }, { id: 2, subject: "keep", value: "x,y" }],
  nested: { list: [null, false, [], { text: "é😀\n\"\`\`\`" }], empty: {} },
};

it.each<Format>(["json", "markdown", "toon", "native-json"])("round trips %s and rejects altered obligations", format => {
  const payload = render(data, format);
  expect(() => verify(data, format, payload)).not.toThrow();
  expect(() => verify(data, format, payload.replace("parse", "wrong"))).toThrow("INVALID_REPRESENTATION");
  expect(() => verify(data, format, "corrupt")).toThrow("INVALID_REPRESENTATION");
});

it("matches the TOON tabular contract and does not silently coerce invalid JSON values", () => {
  expect(render([{ id: 1, active: true }, { id: 2, active: false }], "toon"))
    .toBe("[2]{id,active}:\n  1,true\n  2,false");
  expect(() => render({ value: NaN }, "json")).toThrow("INVALID_REPRESENTATION");
});

it("renders many short code spans within the byte budget", () => {
  const source = { text: "`x".repeat(150_000) };
  const payload = render(source, "markdown");
  expect(Buffer.byteLength(payload)).toBeLessThan(1_048_576);
  verify(source, "markdown", payload);
});
