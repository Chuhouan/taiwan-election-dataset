/** Interior thresholds prevent D3's inclusive upper bound becoming a zero-width bin. */
export function interiorThresholds([lo, hi], ticks) {
  return [...new Set(ticks)].filter((v) => Number.isFinite(v) && v > lo && v < hi).sort((a, b) => a - b);
}

/** Right-continuous empirical CDF. Ties share the same upper cumulative rank. */
export function cumulativeRegions(rows, value, keyOf) {
  const sorted = rows.map((r) => ({ r, key: keyOf(r), x: value(r) }))
    .filter((d) => Number.isFinite(d.x)).sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length;) {
    let end = i + 1;
    while (end < sorted.length && sorted[end].x === sorted[i].x) end++;
    for (let j = i; j < end; j++) sorted[j].y = end / sorted.length * 100;
    i = end;
  }
  return sorted;
}
