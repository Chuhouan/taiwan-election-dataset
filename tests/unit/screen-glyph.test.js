import { test, expect } from "vitest";
import { screenGlyph } from "../../src/core/screen-glyph.js";
test.each([0.8, 1, 1.25, 2])(
  "centres and radii use the same screen scale %s",
  (scale) => {
    const mark = screenGlyph(
      { a: scale, b: 0, c: 0, d: scale, e: 27, f: 83 },
      100,
      80,
      12,
    );
    expect(mark.x).toBe(27 + 100 * scale);
    expect(mark.y).toBe(83 + 80 * scale);
    expect(mark.radiusX).toBe(12 * scale);
    expect(mark.radiusY).toBe(12 * scale);
  },
);
test("panel stretch and rotation preserve the full affine mark, not an averaged radius", () => {
  const m = { a: 1.2, b: 0.5, c: -0.3, d: 0.8, e: 32, f: 77 },
    mark = screenGlyph(m, 40, 60, 9);
  for (const angle of [0, 0.4, 1.8, 3.9]) {
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const [a, b, c, d] = mark.linear;
    expect(mark.x + a * x + c * y).toBeCloseTo(
      m.a * (40 + 9 * x) + m.c * (60 + 9 * y) + m.e,
      10,
    );
    expect(mark.y + b * x + d * y).toBeCloseTo(
      m.b * (40 + 9 * x) + m.d * (60 + 9 * y) + m.f,
      10,
    );
  }
});
