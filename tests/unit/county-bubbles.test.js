import { test, expect } from "vitest";
import * as d3 from "d3";
import { feature } from "topojson-client";
import { readFileSync } from "node:fs";
import { countyBubbles } from "../../src/charts/county-bubbles.js";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../../dist/" + name, import.meta.url), "utf8"),
  );
const topology = read("towns-lod0.json");
const data = read("data.json");
const counties = feature(topology, topology.objects.counties).features;
const towns = feature(topology, topology.objects.towns).features;
const ctx = {
  data,
  counties,
  state: { county: "" },
  d3,
  lodFeatures: [
    new Map(
      towns.map((f) => [
        f.properties.COUNTYCODE + "/" + f.properties.TOWNCODE.slice(5),
        f,
      ]),
    ),
  ],
};
const records = Object.entries(data.president)
  .filter(([, r]) => r.town !== "000")
  .map(([key, r]) => ({ key, r, radius: Math.sqrt(r.total) }));

test.each([
  { tall: false, width: 525, height: 432 },
  { tall: true, width: 1028, height: 1490 },
])("county outlines preserve vote scale with long canvas $tall", ({ tall, width, height }) => {
  const { areas, nodes } = countyBubbles(ctx, records, { x: 10, y: 6, width, height }, tall);
  expect(areas.filter((area) => !area.insetOrigin)).toHaveLength(22);
  expect(areas.filter((area) => area.insetOrigin)).toHaveLength(tall ? 4 : 0);
  if (tall) expect(d3.max(nodes, (d) => d.radius)).toBeGreaterThan(17);
  expect(new Set(nodes.map((d) => d.key)).size).toBe(368);
  const k = nodes[0].radius ** 2 / nodes[0].r.total;
  const rings = new Map(
    areas.filter((a) => !a.insetOrigin).map((a) => [
      a.id,
      a.path
        .split("Z")
        .filter(Boolean)
        .map((s) =>
          s
            .slice(1)
            .split("L")
            .map((p) => p.split(",").map(Number)),
        ),
    ]),
  );
  let gap = Infinity;
  nodes.forEach((d, i) => {
    expect(d.radius).toBeGreaterThan(0);
    expect(d.radius ** 2 / d.r.total).toBeCloseTo(k, 11);
    for (const p of nodes.slice(0, i))
      gap = Math.min(
        gap,
        Math.hypot(d.x - p.x, d.y - p.y) - p.radius - d.radius,
      );
    const paths = rings.get(d.r.county);
    const inside =
      paths.filter((r) => d3.polygonContains(r, [d.x, d.y])).length % 2;
    expect(inside, d.key).toBe(1);
    for (const ring of paths) {
      for (let j = 1; j < ring.length; j++) {
        const [x, y] = ring[j - 1],
          dx = ring[j][0] - x,
          dy = ring[j][1] - y;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((d.x - x) * dx + (d.y - y) * dy) / (dx * dx + dy * dy || 1),
          ),
        );
        gap = Math.min(
          gap,
          Math.hypot(x + t * dx - d.x, y + t * dy - d.y) - d.radius,
        );
      }
    }
  });
  expect(gap).toBeGreaterThan(0);
});
