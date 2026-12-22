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

export function countyBubbles(ctx, nodes, box) {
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
  const side = Math.min(w * 0.245, h * 0.19);
  const projection =
    main.length &&
    fit(main, [
      [x + (single ? 0 : side + 8), y],
      [x + w, y + h],
    ]);
  const byCounty = d3.group(nodes, (d) => d.r.county);
  for (const county of counties) {
    const id = code(county),
      index = offshore.indexOf(id);
    let project = projection;
    const subset = byCounty.get(id) || [];
    if (index >= 0) {
      const cx = single ? x + w / 2 : x + side * 0.5,
        cy = single ? y + h / 2 : y + h * (0.27 + 0.205 * index);
      const hw = single ? w * 0.47 : side * 0.46,
        hh = single ? h * 0.47 : h * 0.071;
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
        labels.push({ id, x: cx, y: cy - hh - 5, name: ctx.data.counties[id] });
    }
    const projectRings = shape => polygons(shape).flatMap(p => p.map(ring =>
      ring.map(pt => project(pt).map(v => Math.round(v * 1000) / 1000))));
    const toPath = rings => rings.map(ring => "M" + ring.join("L") + "Z").join("");
    const rings = projectRings(county);
    const path = toPath(rings);
    areas.push({ id, path, empty: !subset.length });
    if (!subset.length) continue;
    const flat = rings.flat(),
      xs = flat.map((p) => p[0]),
      ys = flat.map((p) => p[1]);
    const bounds = {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
    areas.at(-1).bounds = bounds;
    const localTowns = ctx.towns || [...ctx.lodFeatures[0].values()].filter(f => f.properties.TOWNCODE);
    const townKeys = subset.map(d => ctx.lodFeatures[0].get(d.key));
    const aligned = subset.every((d,i) => d.r.town !== "000" && townKeys[i]?.properties.TOWNCODE);
    if (aligned) {
      areas.at(-1).townPaths = localTowns.filter(f => code(f) === id).map(f => toPath(projectRings(f))).join("");
      subset.forEach((node,i) => {
        const town = townKeys[i], rings = projectRings(town), points = rings.flat();
        const xs = points.map(p=>p[0]), ys=points.map(p=>p[1]);
        const cells = cellsFor(rings, Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys));
        const [ax,ay] = project(geoCentroid(town));
        groups.push({items:[{...node,ax,ay,townPath:toPath(rings)}],cells});
      });
      continue;
    }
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
  base.selectAll(".bubble-town-borders").data(frame.areas.filter(d=>d.townPaths),d=>d.id).join("path")
    .attr("class","bubble-town-borders").attr("d",d=>d.townPaths);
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

// A true magnification of the county and its disks, not a second packing.
// Keep the main map in place and only rebuild the detail on a county change.
export function countyDetail(ctx, svg, frame, w, h) {
  const detail = svg
    .selectAll(".county-detail")
    .data(frame ? [frame] : [])
    .join("g")
    .attr("class", "county-detail")
    .attr("pointer-events", "none")
    .attr("aria-hidden", "true");
  if (!frame) return null;
  detail.selectAll("*").remove();
  const width = w * 0.214,
    height = Math.min(h - 230, width * 1.12);
  const left = w * 0.042,
    top = Math.max(43, (h - height - 136) / 2);
  detail.attr("transform", "translate(" + left + "," + top + ")");
  const title = detail
    .append("text")
    .attr("class", "county-name")
    .attr("y", -14);
  const amount = detail
    .append("text")
    .attr("x", width)
    .attr("y", -15)
    .attr("text-anchor", "end");
  detail
    .append("path")
    .attr("d", "M0 0H" + width)
    .attr("stroke", "var(--v6-rule)");
  const group = detail.append("g");
  const outline = group
    .append("path")
    .attr("class", "county-outline")
    .attr("fill-rule", "evenodd");
  const townBorders = group.append("path").attr("class","bubble-town-borders");
  const caption = detail.append("text").attr("y", height + 39);
  let current;
  const shapes = svg.selectAll(".county-bubble-map path[data-county]");
  return (row) => {
    const id = row.county;
    if (id !== current) {
      const area = frame.areas.find((a) => a.id === id);
      detail.attr("display", area?.bounds ? null : "none");
      shapes.classed("active", (a) => a.id === id);
      current = id;
      if (!area?.bounds) return;
      const b = area.bounds;
      const k = Math.min(width / b.w, height / b.h);
      group.attr(
        "transform",
        "translate(" +
          (width - k * b.w) / 2 +
          "," +
          (18 + (height - k * b.h) / 2) +
          ") scale(" +
          k +
          ") translate(" +
          -b.x +
          "," +
          -b.y +
          ")",
      );
      title.text(ctx.data.counties[id]);
      const nodes = frame.nodes.filter((n) => n.r.county === id);
      amount.text(
        ctx.isLeg()
          ? nodes.length + " 個選區"
          : nodes[0].r.town === "000"
            ? "縣市合計"
            : nodes.length + " 個鄉鎮市區",
      );
      caption.text("局部放大 ×" + k.toFixed(1) + "　·　點選氣泡固定查看");
      outline.attr("d", area.path);
      townBorders.attr("d", area.townPaths || null);
      group.selectAll("path.county-town-pick").data(nodes.filter(n=>n.townPath),d=>d.key).join("path")
        .attr("class","county-town-pick").attr("d",d=>d.townPath).attr("fill","transparent")
        .attr("pointer-events","fill")
        .on("pointerenter",(_,d)=>{ctx.setRegionHover(d.key);ctx.showLinkedReading(d.r);})
        .on("click",(e,d)=>{e.stopPropagation();ctx.selectRegion(d.key,false);});
      group
        .selectAll("circle")
        .data(nodes, (d) => d.key)
        .join("circle")
        .attr("cx", (d) => d.x)
        .attr("cy", (d) => d.y)
        .attr("r", (d) => d.radius)
        .attr("fill", (d) => ctx.fill(d.r, d.key))
        .attr("pointer-events", "fill")
        .style("cursor", "pointer")
        .on("pointerenter", (_, d) => {
          ctx.setRegionHover(d.key);
          ctx.showLinkedReading(d.r);
        })
        .on("pointerleave", () => {
          ctx.setRegionHover("");
          ctx.showLinkedReading(ctx.records[ctx.state.key]);
        })
        .on("click", (e, d) => {
          e.stopPropagation();
          ctx.selectRegion(d.key, false);
        });
    }
    group
      .selectAll("circle")
      .classed("current", (d) => d.key === ctx.keyOf(row));
  };
}
