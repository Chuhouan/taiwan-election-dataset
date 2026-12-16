// Navigation thumbnails use the current ballot and scope. All geometry is rebuilt
// only on deliberate dwell, outside the pointer target and the chart render loop.
export function installAtlasPreviews(ctx) {
  const { d3, $ } = ctx;
  const root = $(".atlas-tabs"),
    preview = document.createElement("div");
  preview.className = "atlas-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.hidden = true;
  root.after(preview);
  let timer;
  function close() {
    clearTimeout(timer);
    preview.hidden = true;
  }
  function draw(key, rows) {
    const svg = d3.create("svg").attr("viewBox", "0 0 216 110");
    const color = (r) => ctx.color(r.candidates[0].party);
    const candidates = ctx.records["00000/000"]?.candidates ?? [];
    let metric = "各地第一名政黨";
    if ((key === "map" || key === "small") && !ctx.isLeg()) {
      const features = rows[0].town === "000" ? ctx.counties : ctx.towns;
      if(!features?.length)return;
      const records = new Map(rows.map((r) => [ctx.keyOf(r), r]));
      const shapes = features.filter((f) => records.has(ctx.geoKey(f)));
      if (!shapes.length) return;
      const maps = key === "small" ? candidates.slice(0, 3) : [null];
      const w = 216 / maps.length;
      const main = shapes.filter(
        (f) => !["09007", "09020", "10016"].includes(f.properties.COUNTYCODE),
      );
      const shown = main.length ? main : shapes;
      const project = d3.geoMercator().fitExtent(
        [
          [4, 3],
          [w - 4, 107],
        ],
        { type: "FeatureCollection", features: shown },
      );
      const path = d3.geoPath(project);
      for (const [i, c] of maps.entries()) {
        svg
          .append("g")
          .attr("transform", "translate(" + w * i + ",0)")
          .selectAll("path")
          .data(shown)
          .join("path")
          .attr("d", path)
          .attr("fill", (f) => {
            const r = records.get(ctx.geoKey(f));
            return c
              ? d3.interpolateRgb(
                  "#eaf1ea",
                  ctx.color(c.party),
                )(Math.min(1, ctx.shareOf(r, c.name) / 65))
              : color(r);
          });
      }
      if (key === "small") metric = "候選人得票率";
      if (main.length) metric += " · 本島";
    } else if (key === "bubble") {
      metric = "圓面積 · 有效票";
      const max = d3.max(rows, (r) => r.total);
      const circles = rows
        .slice()
        .sort((a, b) => b.total - a.total)
        .map((r) => ({ row: r, r: Math.sqrt(r.total / max) * 25 }));
      d3.packSiblings(circles);
      const k = Math.min(
        104 / (d3.max(circles, (d) => Math.abs(d.x) + d.r) || 1),
        53 / (d3.max(circles, (d) => Math.abs(d.y) + d.r) || 1),
      );
      svg
        .selectAll("circle")
        .data(circles)
        .join("circle")
        .attr("cx", (d) => 108 + k * d.x)
        .attr("cy", (d) => 55 + k * d.y)
        .attr("r", (d) => d.r * k)
        .attr("fill", (d) => color(d.row))
        .attr("opacity", 0.78);
    } else if (key === "ternary") {
      metric = "三方得票率";
      svg
        .append("path")
        .attr("d", "M108 3L48 107H168Z")
        .attr("stroke", "currentColor")
        .attr("fill", "none")
        .attr("opacity", 0.55);
      const [a, b, c] = candidates;
      if (!c) return;
      svg
        .selectAll("circle")
        .data(rows)
        .join("circle")
        .attr(
          "cx",
          (r) => 108 + 0.6 * (ctx.shareOf(r, c.name) - ctx.shareOf(r, b.name)),
        )
        .attr("cy", (r) => 107 - 1.04 * ctx.shareOf(r, a.name))
        .attr("r", rows.length > 90 ? 1.45 : 2.7)
        .attr("fill", color)
        .attr("opacity", 0.72);
    } else if (key === "hex" || key === "small" || key === "map") {
      const cols = Math.ceil(Math.sqrt(rows.length * 1.9)),
        count = Math.ceil(rows.length / cols);
      const size = Math.min(210 / (cols + 0.5), 104 / count);
      const hex = "M0,-.54L.46,-.27V.27L0,.54L-.46,.27V-.27Z";
      const ordered = rows
        .slice()
        .sort((a, b) => color(a).localeCompare(color(b)));
      const g = svg
        .append("g")
        .attr(
          "transform",
          "translate(" +
            (108 - ((cols - 0.5) * size) / 2) +
            "," +
            (55 - ((count - 1) * size * 0.92) / 2) +
            ") scale(" +
            size +
            ")",
        );
      if (key === "small" || key === "map") metric = "區域席次";
      g.selectAll("path")
        .data(ordered)
        .join("path")
        .attr(
          "d",
          key === "small"
            ? "M-.43,0a.43,.43 0 1,0 .86,0a.43,.43 0 1,0 -.86,0"
            : hex,
        )
        .attr("fill", color)
        .attr(
          "transform",
          (_, i) =>
            "translate(" +
            ((i % cols) + (Math.floor(i / cols) % 2) * 0.5) +
            "," +
            Math.floor(i / cols) * 0.92 +
            ")",
        );
    } else {
      metric = "前兩名差距 · 地區數";
      const values = rows
        .filter((r) => r.candidates.length > 1)
        .map(ctx.marginOf);
      const upper = Math.max(1, ...values);
      const bins = d3
        .bin()
        .domain([0, upper])
        .thresholds(
          Array.from({ length: 23 }, (_, i) => (upper * (i + 1)) / 24),
        )(values);
      const max = Math.max(1, ...bins.map((b) => b.length));
      svg
        .selectAll("rect")
        .data(bins)
        .join("rect")
        .attr("x", (_, i) => (i * 215) / bins.length)
        .attr("y", (b) => 108 - (104 * b.length) / max)
        .attr("width", 215 / bins.length - 1)
        .attr("height", (b) => (104 * b.length) / max)
        .attr("fill", "currentColor");
    }
    return { svg: svg.node(), metric };
  }
  function start(button) {
    close();
    if (
      !ctx.atlasDesktop.matches ||
      !ctx.data ||
      button.disabled ||
      (button.matches(".active") && ctx.atlasView !== "compare")
    )
      return;
    timer = setTimeout(() => {
      const rows = ctx.scoped();
      if (!rows.length) return;
      const key = button.dataset.chart;
      const sketch = draw(key, rows);
      if (!sketch) return;
      const caption = document.createElement("span");
      caption.textContent = sketch.metric;
      preview.replaceChildren(sketch.svg, caption);
      const box = button.getBoundingClientRect();
      preview.style.left = Math.max(12, box.left + box.width / 2 - 116) + "px";
      preview.style.top = box.bottom + 3 + "px";
      preview.hidden = false;
    }, 310);
  }
  for (const tab of root.querySelectorAll("button")) {
    tab.addEventListener("pointerenter", () => start(tab));
    tab.addEventListener("pointerleave", close);
    tab.addEventListener("pointerdown", close);
    tab.addEventListener("click", close);
  }
  window.addEventListener("scroll", close, { passive: true });
  window.addEventListener("blur", close);
  window.addEventListener("resize", close);
}
