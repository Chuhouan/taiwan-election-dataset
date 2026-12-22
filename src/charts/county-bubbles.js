import { geoCentroid } from "d3";

// Project the same polygons for both drawing and packing. Even-odd scan lines
// leave enclaves (Taipei, Chiayi) open, including in multipolygons.
const offshore = ["09007", "09020", "10016"];
const code = (f) => f.properties.COUNTYCODE;
const polygons = (f) =>
  f.geometry.type === "Polygon"
    ? [f.geometry.coordinates]
    : f.geometry.coordinates;

function cellsFor(rings, width, height) {
  const step = Math.max(width, height) / 85;
  const segments = [];
  let left = Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = ring[i - 1],
        [u, v] = ring[i],
        dx = u - x,
        dy = v - y;
      left = Math.min(left, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (dx || dy)
        segments.push({ x, y, u, v, dx, dy, k: 1 / (dx * dx + dy * dy) });
    }
  }
  const cells = [];
  for (let y = top + step / 2; y < bottom; y += step) {
    const xs = segments
      .filter((e) => e.y > y !== e.v > y)
      .map((e) => e.x + ((y - e.y) * e.dx) / e.dy)
      .sort((a, b) => a - b);
    for (let j = 1; j < xs.length; j += 2) {
      for (
        let x = left + Math.ceil((xs[j - 1] - left) / step) * step;
        x < xs[j];
        x += step
      )
        cells.push({ x, y, room: Math.min(x - xs[j - 1], xs[j] - x) });
    }
  }
  // Only cells within the maximum possible clearance of a segment need it.
  for (const e of segments) {
    const x0 = Math.min(e.x, e.u),
      x1 = Math.max(e.x, e.u),
      y0 = Math.min(e.y, e.v),
      y1 = Math.max(e.y, e.v);
    for (const c of cells) {
      if (
        c.x + c.room < x0 ||
        c.x - c.room > x1 ||
        c.y + c.room < y0 ||
        c.y - c.room > y1
      )
        continue;
      const dx = c.x - e.x,
        dy = c.y - e.y;
      const t = Math.max(0, Math.min(1, (dx * e.dx + dy * e.dy) * e.k));
      const dist2 = (dx - t * e.dx) ** 2 + (dy - t * e.dy) ** 2;
      if (dist2 < c.room * c.room) c.room = Math.sqrt(dist2);
    }
  }
  return cells;
}

function place(group, scale) {
  const { cells, items } = group;
  const occupied = [];
  for (const d of items) {
    const radius = d.radius * scale;
    let best,
      score = Infinity;
    for (const c of cells) {
      if (c.room < radius * 1.08) continue;
      const distance = (c.x - d.ax) ** 2 + (c.y - d.ay) ** 2;
      if (distance >= score) continue;
      let ok = true;
      for (const other of occupied) {
        if (
          (c.x - other.x) ** 2 + (c.y - other.y) ** 2 <
          ((radius + other.radius) * 1.11) ** 2
        ) {
          ok = false;
          break;
        }
      }
      if (ok) {
        best = c;
        score = distance;
      }
    }
    if (!best) return null;
    occupied.push({ ...d, x: best.x, y: best.y, radius });
  }
  return occupied;
}

export function countyBubbles(ctx, nodes, box, tall = false) {
  if (!nodes.length) return { areas: [], labels: [], nodes: [] };
  const { d3 } = ctx,
    single = ctx.state.county;
  const counties = ctx.counties.filter((f) => !single || code(f) === single);
  const main = counties.filter((f) => !offshore.includes(code(f)));
  const areas = [],
    groups = [],
    labels = [];
  const { width: w, height: h, x, y } = box;
  const fit = (features, extent) =>
    d3.geoMercator().fitExtent(extent, { type: "FeatureCollection", features });
  const side = Math.min(w * (tall ? 0.18 : 0.245), h * 0.19);
  const projection =
    main.length &&
    fit(main, [
      [x + (single ? 0 : side + 8), y],
      [x + w, y + h],
    ]);
  if (tall && projection) {
    const [[, top]] = d3.geoPath(projection).bounds({ type: "FeatureCollection", features: main });
    const [tx, ty] = projection.translate();
    projection.translate([tx, ty + y - top]);
  }
  const byCounty = d3.group(nodes, (d) => d.r.county);
  for (const county of counties) {
    const id = code(county),
      index = offshore.indexOf(id);
    let project = projection;
    const subset = byCounty.get(id) || [];
    const projectRings = (shape) => polygons(shape).flatMap(p => p.map(ring =>
      ring.map(pt => project(pt).map(v => Math.round(v * 1000) / 1000))));
    const toPath = rings => rings.map(ring => "M" + ring.join("L") + "Z").join("");
    if (index >= 0) {
      const { cx, cy, hw, hh } = {
        cx: single ? x + w / 2 : x + side * 0.5,
        cy: single ? y + h / 2 : y + h * (0.27 + 0.205 * index),
        hw: single ? w * 0.47 : side * 0.46,
        hh: single ? h * 0.47 : h * (tall ? 0.085 : 0.071),
      };
      // Give remote Wuqiu a separate inset next to Kinmen.
      if (id === "09020") {
        const parts = polygons(county);
        const portion = (remote) => ({
          type: "Feature",
          geometry: {
            type: "MultiPolygon",
            coordinates: parts.filter((p) => p[0][0][0] > 119 === remote),
          },
        });
        const local = fit(
          [portion(false)],
          [
            [cx - hw, cy - hh],
            [cx + hw * 0.52, cy + hh],
          ],
        );
        const remote = fit(
          [portion(true)],
          [
            [cx + hw * 0.66, cy - hh * 0.45],
            [cx + hw, cy + hh * 0.35],
          ],
        );
        project = (point) => (point[0] > 119 ? remote(point) : local(point));
      } else {
        project = fit(
          [county],
          [
            [cx - hw, cy - hh],
            [cx + hw, cy + hh],
          ],
        );
      }
      if (!single)
        labels.push({ id, x: cx, y: cy - hh - 9, name: ctx.data.counties[id] });
    }
    const rings = projectRings(county);
    const path = toPath(rings);
    const flat = rings.flat(),
      xs = flat.map((p) => p[0]),
      ys = flat.map((p) => p[1]);
    const bounds = {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
    areas.push({ id, path, bounds, empty: !subset.length });
    if (!subset.length) continue;
    // Constrain disks to their county, and use individual town centroids
    // to preserve relative geography where the available space permits it.
    const cells = cellsFor(rings, bounds.w, bounds.h);
    const items = subset
      .map((d) => {
        const town = ctx.lodFeatures[0].get(d.key);
        const [ax, ay] = project(geoCentroid(town || county));
        return { ...d, ax, ay };
      })
      .sort((a, b) => b.radius - a.radius);
    groups.push({ items, cells });
  }
  // Find a single limiting scale across all counties. No clipping, minimum
  // radius, or separate inflation of offshore votes.
  const bound = (g) => d3.max(g.cells, (c) => c.room) / g.items[0].radius;
  groups.forEach((g) => {
    g.limit = bound(g);
  });
  groups.sort((a, b) => a.limit - b.limit);
  let scale = groups[0].limit;
  for (const g of groups) {
    if (place(g, scale)) continue;
    let low = 0,
      high = scale;
    for (let i = 0; i < 10; i++) {
      const mid = (low + high) / 2;
      if (place(g, mid)) low = mid;
      else high = mid;
    }
    scale = low;
  }
  // Greedy positions can change at a smaller radius. Verify the final pass,
  // including every district, before handing geometry to the interactive chart.
  for (let i = 0; i < 24 && scale > 0; i++, scale *= 0.96) {
    const packed = groups.map((g) => place(g, scale));
    if (packed.every(Boolean) && packed.flat().length === nodes.length)
      return { areas, labels, nodes: packed.flat() };
  }
  throw new Error("無法將全部地區對應至縣市邊界");
}

export function drawCountyFrame(svg, frame) {
  const base = svg
    .selectAll(".county-bubble-map")
    .data(frame ? [frame] : [])
    .join("g")
    .attr("class", "county-bubble-map")
    .attr("pointer-events", "none")
    .attr("aria-hidden", "true")
    .lower();
  if (!frame) return;
  base
    .selectAll("path[data-county]")
    .data(frame.areas, (d) => d.id)
    .join("path")
    .attr("data-county", (d) => d.id)
    .attr("fill-rule", "evenodd")
    .attr("d", (d) => d.path)
    .attr("stroke-linejoin", "round")
    .classed("empty", (d) => d.empty);
  base
    .selectAll("text")
    .data(frame.labels, (d) => d.id)
    .join("text")
    .attr("text-anchor", "middle")
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("class", "bubble-island-name")
    .attr("data-place-name", "")
    .text((d) => d.name);
}
