/** One normalized mark, in viewport CSS pixels, including SVG and CSS transforms. */
export function screenGlyph(matrix, x, y, radius) {
  const linear = [matrix.a, matrix.b, matrix.c, matrix.d].map(
    (v) => v * radius,
  );
  return {
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
    linear,
    radiusX: Math.hypot(linear[0], linear[2]),
    radiusY: Math.hypot(linear[1], linear[3]),
  };
}
export function glyphMatrix({ linear }) {
  return `matrix(${linear.join(",")},0,0)`;
}
