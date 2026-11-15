import { test, expect } from "vitest";
import { compactUnitName, textFitsHex } from "../../src/charts/unit-labels.js";
test("county abbreviations distinguish the city and county pairs", () => {
  const names = ["10004", "10018", "10010", "10020"].map((county) =>
    compactUnitName({ county, town: "000" }, ""),
  );
  expect(new Set(names).size).toBe(4);
});
test("hex text fit checks sloping corners, not only the enclosing rectangle", () => {
  expect(textFitsHex({ x: -12, y: -6, width: 24, height: 12 }, 20)).toBe(true);
  expect(textFitsHex({ x: -16, y: 9, width: 32, height: 8 }, 20)).toBe(false);
});
