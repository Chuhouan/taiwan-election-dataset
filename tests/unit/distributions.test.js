import { describe, it, expect } from "vitest";
import { bin, scaleLinear, max } from "d3";
import { interiorThresholds, cumulativeRegions } from "../../src/data/distributions.js";

describe("competition intervals", () => {
  for (const values of [[0, 10, 49.5, 50], [0, 0], [], [10, 100, 2000], [0, 40.05, 100]]) {
    it("keeps every observation exactly once with a positive interval: " + values.join(), () => {
      const scale = scaleLinear().domain([0, Math.max(5, max(values) || 0)]).nice();
      const bins = bin().domain(scale.domain()).thresholds(interiorThresholds(scale.domain(), scale.ticks(20)))(values);
      expect(bins.flat()).toHaveLength(values.length);
      expect(bins.every(b => b.x1 > b.x0)).toBe(true);
      if (values.length) {
        const terminal = bins.find(b => b.includes(max(values)));
        expect(terminal.x1).toBeGreaterThan(terminal.x0);
        if (max(values) === scale.domain()[1]) expect(bins.at(-1)).toContain(max(values));
      }
    });
  }
});
describe("right-continuous empirical CDF", () => {
  it("uses upper ranks for exact ties, without rounded share buckets", () => {
    const rows = [{ id: 1, v: 40 }, { id: 2, v: 20 }, { id: 3, v: 40 }, { id: 4, v: 40.00001 }];
    const result = cumulativeRegions(rows, d => d.v, d => d.id);
    expect(result.map(d => d.y)).toEqual([25, 75, 75, 100]);
    expect(result.map(d => d.key)).toEqual([2, 1, 3, 4]);
    expect(rows[0]).not.toHaveProperty("y");
    expect(cumulativeRegions([], d => d.v, d => d.id)).toEqual([]);
    expect(cumulativeRegions(rows.slice(0, 1), d => d.v, d => d.id)[0].y).toBe(100);
  });
});
