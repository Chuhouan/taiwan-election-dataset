/** src/charts/beeswarm.js — explicit visualization service dependencies. */
export function install(ctx) {
  Object.assign(ctx, { drawBeeswarm });
  // Preserve each observed X. Only the perpendicular offset is free to vary.
  // A shrinking window of neighbours replaces repeated whole-scene simulation.
  function packLanes(nodes, pitch) {
    const lanes = ctx.d3.group(nodes, d => d.ty);
    let diameter = 10.3;
    for (const lane of lanes.values()) lane.sort((a,b) => a.x-b.x || a.key.localeCompare(b.key));
    for (let pass=0; pass<10; pass++) {
      let extent = 0;
      for (const lane of lanes.values()) {
        let start=0;
        lane.forEach((point,i) => {
          while (start<i && point.x-lane[start].x>=diameter) start++;
          const spans=[];
          for (let j=start; j<i; j++) {
            const p=lane[j], dy=Math.sqrt(Math.max(0,diameter**2-(point.x-p.x)**2));
            spans.push([p.y-dy,p.y+dy]);
          }
          spans.sort((a,b)=>a[0]-b[0]);
          let above=point.ty, below=point.ty;
          for (const [lo,hi] of spans) if (above>lo && above<hi) above=hi;
          for (let j=spans.length-1;j>=0;j--) {
            const [lo,hi]=spans[j];
            if (below>lo && below<hi) below=lo;
          }
          point.y=above-point.ty < point.ty-below ? above : below;
          extent=Math.max(extent, Math.abs(point.y-point.ty)+diameter/2);
        });
      }
      if (extent <= pitch*.47 || pass===9) break;
      diameter *= Math.max(.68, Math.min(.92, Math.sqrt(pitch*.45/extent)));
    }
    return diameter*.434;
  }
  function drawBeeswarm() {
    const host = ctx.chartDimensions(),
      cw = host.width,
      ch = host.height,
      svg = ctx.d3.select("#scatter").attr("viewBox", `0 0 ${cw} ${ch}`);
    svg.selectAll("*").remove();
    ctx.altMode = "swarm";
    const rs = ctx.scoped().filter(r => Number.isFinite(ctx.marginOf(r))),
      parties = [...new Set(rs.map((r) => r.candidates[0].party))],
      left = ctx.atlasDesktop?.matches && cw>900 ? 114 : 78,
      right = cw - 45,
      top = ctx.chartToolsBottom() + 62,
      bottom = ch - 65,
      x = ctx.d3
        .scaleLinear()
        .domain([
          0,
          Math.max(10, ctx.d3.max(rs, (r) => ctx.marginOf(r)) * 1.06),
        ])
        .nice()
        .range([left, right]),
      y = ctx.d3
        .scalePoint()
        .domain(parties)
        .range([top + 25, bottom - 25])
        .padding(0.5);
    const nodes = rs.map((r) => ({
      r,
      key: ctx.keyOf(r),
      x: x(ctx.marginOf(r)),
      y: y(r.candidates[0].party),
      ty: y(r.candidates[0].party),
    }));
    const dotRadius = packLanes(nodes, y.step());
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("data-axis", "margin")
      .attr("transform", `translate(0,${bottom})`)
      .call(
        ctx.d3
          .axisBottom(x)
          .ticks(6)
          .tickFormat((d) => ctx.atlasDesktop?.matches ? String(d) : d+" pp"),
      );
    parties.forEach((p) => {
      svg
        .append("line")
        .attr("x1", left)
        .attr("x2", right)
        .attr("y1", y(p))
        .attr("y2", y(p))
        .attr("stroke", "#dde5ef")
        .attr("stroke-dasharray", "3 4");
      svg
        .append("text")
        .attr("class", "swarm-party")
        .attr("x", left - 13)
        .attr("y", y(p) + 4)
        .attr("text-anchor", "end")
        .attr("fill", ctx.color(p))
        .text(p);
      if (y.step()>44) svg.append("text").attr("class","swarm-count")
        .attr("x",left-13).attr("y",y(p)+22).attr("text-anchor","end")
        .text(nodes.filter(d=>d.r.candidates[0].party===p).length+" 區");

    });
    const circles = svg
      .selectAll(".swarm-dot")
      .data(nodes)
      .join("circle")
      .attr("class", "swarm-dot")
      .classed("mark-selected", (d) => d.key === ctx.state.key)
      .attr("cx", (d) => x(ctx.marginOf(d.r)))
      .attr("cy", (d) => d.y)
      .attr("r", (d) => (d.key === ctx.state.key ? dotRadius*1.35 : dotRadius))
      .attr("fill", (d) => ctx.color(d.r.candidates[0].party))
      .attr("stroke", (d) => (d.key === ctx.state.key ? "#142b48" : "none"));
    ctx.wireChart(circles);
    const closest = ctx.d3.least(nodes, (d) => ctx.marginOf(d.r)),
      chosen = nodes.find((d) => d.key === ctx.state.key),
      annotations = [
        ...new Map(
          [closest, ctx.d3.greatest(nodes,d=>ctx.marginOf(d.r)), chosen].filter(Boolean).map((d) => [d.key, d]),
        ).values(),
      ];
    ctx.drawCallouts(
      svg,
      annotations
        .sort((a, b) => (b.key === ctx.state.key) - (a.key === ctx.state.key))
        .map((d) => ({
          ...d,
          x: x(ctx.marginOf(d.r)),
          label:
            (d.key === ctx.state.key ? "檢視 · " : d===closest ? "最接近 · " : "最大差距 · ") +
            ctx.areaName(d.r, true) +
            " " +
            ctx.marginOf(d.r).toFixed(2) +
            (cw>900?" 個百分點":" pp"),
        })),
      { left, top: top + 5, right, bottom: bottom - 8 },
      "swarm-annotations",
    );
    svg
      .append("text")
      .attr("class", "ternary-hint")
      .attr("x", left)
      .attr("y", top - 47)
      .text("接近的競爭 ←");
    svg
      .append("text")
      .attr("class", "ternary-hint")
      .attr("x", right)
      .attr("y", top - 47)
      .attr("text-anchor", "end")
      .text("→ 較大差距");
    ctx.$("#legend").innerHTML =
      '<div class="legend-title">每點一' +
      (ctx.isLeg()
        ? "選區"
        : ctx.state.level === "town"
          ? "鄉鎮市區"
          : "縣市") +
      ' · 依第一名政黨分列</div><div class="legend-foot">橫軸＝前兩名差距，縱向僅作避讓；點大小一致。</div>';
    ctx.$("#view-description").textContent =
      "競爭差距蜂群 · " + nodes.length + " 個地區";
    ctx.$("#chart-coordinate").textContent = "BEESWARM / WINNING MARGIN";
  }
}
