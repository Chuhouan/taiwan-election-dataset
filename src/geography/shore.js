import { merge } from "topojson-client";

const outlines = new WeakMap();
// Merge the actual active topology. Offshore insets have separate projections.
export function mainlandOutline(topology) {
  if (!outlines.has(topology)) {
    const parts = topology.objects.counties.geometries.filter(
      g => !["09007", "09020", "10016"].includes(g.properties.COUNTYCODE),
    );
    outlines.set(topology, merge(topology, parts));
  }
  return outlines.get(topology);
}

export function drawShore(ctx, layer, path) {
  if (!ctx.atlasDesktop?.matches || !ctx.topology?.objects.counties) return;
  layer.append("path").attr("class", "atlas-coast")
    .attr("aria-hidden", "true").attr("pointer-events", "none")
    .attr("fill", "none").attr("d", path(mainlandOutline(ctx.topology)));
}
