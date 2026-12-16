import { bindPointPicker, pointTarget } from "../charts/point-picking.js";
import { partyEmblemURL } from "../ui/party-emblems.js";
import { motionDuration, animateMotion } from "../core/motion.js";
import { partySymbolPath } from "./party-symbols.js";
/** src/charts/ternary.js — explicit visualization service dependencies. */
export function install(ctx) {
  Object.assign(ctx, { drawTernary, attachTernaryBrush });
  function drawTernary(target = null, dimensions = null, publication = false) {
    const host = dimensions || ctx.chartDimensions(),
      cw = host.width,
      ch = host.height,
      svg = (target || ctx.d3.select("#scatter")).attr(
        "viewBox",
        `0 0 ${cw} ${ch}`,
      );
    const oldContent = !publication && ctx.altMode === "ternary" ? svg.select(".ternary-content").node()?.getAttribute("transform") : null;
    const oldMini = !publication ? svg.select(".ternary-overview").node()?.cloneNode(true) : null;
    const oldViewport = oldMini?.querySelector("rect");
    const oldFocus = svg.attr("data-focus");
    svg.selectAll("*").interrupt();
    svg.on(".zoom", null);
    svg.selectAll("*").remove();
    const camera = ctx.ternaryCamera || [1, 0, 0];
    let baseK = 1,
      baseX = 0,
      baseY = 0;
    ctx.altMode = "ternary";
    const cs = ctx.records["00000/000"].candidates,
      rs = ctx.scoped(),
      top = publication ? 35 : ctx.chartToolsBottom() + 42,
      bottom = ch - (!publication && ctx.dualMode
        ? (ctx.chartOptions.ternaryFocus ? 78 : 96)
        : (ctx.chartOptions.ternaryFocus ? 32 : 56)),
      compact = !publication && ctx.dualMode && cw < 510,
      side = Math.min(
        cw - 120,
        (Math.max(100, bottom - top - 25) * 2) / Math.sqrt(3),
      ),
      th = (side * Math.sqrt(3)) / 2,
      cx = cw / 2;
    const vs = [
        [cx, top],
        [cx - side / 2, top + th],
        [cx + side / 2, top + th],
      ],
      point = (a, b, c) => [
        a * vs[0][0] + b * vs[1][0] + c * vs[2][0],
        a * vs[0][1] + b * vs[1][1] + c * vs[2][1],
      ];
    if (ctx.chartOptions.ternaryFocus) {
      const key = svg
        .append("g")
        .attr("class", "ternary-axis-key")
        .attr("pointer-events", "none");
      for (const [index, x, anchor, arrow] of [
        [1, cw < 570 ? 16 : Math.max(28,cw*.5-side*.7), "start", "↙"],
        [0, cw / 2, "middle", "↑"],
        [2, cw < 570 ? cw - 16 : Math.min(cw-28,cw*.5+side*.7), "end", "↘"],
      ]) {
        const name = key
          .append("text")
          .attr("x", x)
          .attr("y", top - 19)
          .attr("text-anchor", anchor)
          .attr("font-size", 13)
          .attr("font-weight", 600)
          .attr("fill", ctx.color(cs[index].party))
          .text(cs[index].name + " " + arrow);
        const emblem = !publication && partyEmblemURL(cs[index].party, ctx.state.e);
        if (emblem) {
          const width = name.node().getComputedTextLength();
          const start = anchor === "end" ? x - width : anchor === "middle" ? x - width/2 : x;
          if (anchor === "start") name.attr("x", x+17);
          key.append("image").attr("href", emblem)
            .attr("x", anchor === "start" ? x : start-17)
            .attr("y", top-31).attr("width", 13).attr("height", 13);
        }
      }
    }
    const clipId = publication
        ? "publication-ternary-clip"
        : "ternary-plot-clip",
      clip = svg.append("defs").append("clipPath").attr("id", clipId);
    clip
      .append("rect")
      .attr("x", 25)
      .attr("y", top - 15)
      .attr("width", Math.max(1, cw - 50))
      .attr("height", Math.max(1, bottom - top + 15));
    const viewport = svg
        .append("g")
        .attr(
          "clip-path",
          ctx.chartOptions.ternaryFocus ||
            camera.some((v, i) => v !== (i ? 0 : 1))
            ? "url(#" + clipId + ")"
            : null,
        ),
      g = viewport.append("g").attr("class", "ternary-content");
    g.append("path")
      .attr("d", "M" + vs.map((v) => v.join(",")).join("L") + "Z")
      .attr("fill", "var(--paper)")
      .attr("stroke", "var(--line)");
    // A faint wash goes from each corner to its opposite edge.
    const defs=svg.select("defs");
    vs.forEach(([x,y],i)=>{
      const a=vs[(i+1)%3], b=vs[(i+2)%3],id=clipId+"-wash-"+i;
      const gradient=defs.append("linearGradient").attr("id",id).attr("gradientUnits","userSpaceOnUse")
        .attr("x1",x).attr("y1",y).attr("x2",(a[0]+b[0])/2).attr("y2",(a[1]+b[1])/2);
      gradient.append("stop").attr("stop-color",ctx.color(cs[i].party)).attr("stop-opacity",.17);
      gradient.append("stop").attr("offset","70%").attr("stop-color",ctx.color(cs[i].party)).attr("stop-opacity",0);
      g.append("path").attr("d","M"+vs.map(v=>v.join(",")).join("L")+"Z")
        .attr("fill","url(#"+id+")").attr("pointer-events","none");
    });
    for (let i = 1; i < 10; i++) {
      let t = i / 10;
      [
        [point(t, 0, 1 - t), point(t, 1 - t, 0)],
        [point(0, t, 1 - t), point(1 - t, t, 0)],
        [point(0, 1 - t, t), point(1 - t, 0, t)],
      ].forEach((p) =>
        g
          .append("path")
          .attr("d", "M" + p.map((v) => v.join(",")).join("L"))
          .attr("stroke", "var(--ink-2)").attr("stroke-opacity",.16).attr("vector-effect","non-scaling-stroke")
          .attr("stroke-width", 0.8),
      );
      g.append("text")
        .attr("x", point(t, 1 - t, 0)[0] - 8)
        .attr("y", point(t, 1 - t, 0)[1] + 3)
        .attr("text-anchor", "end")
        .attr("class", "ternary-tick ternary-scale-tick")
        .text(Math.round(t * 100) + "%");
    }
    vs.forEach((v, i) => {
      g.append("circle")
        .attr("cx", v[0])
        .attr("cy", v[1])
        .attr("r", 4)
        .attr("fill", ctx.color(cs[i].party));
      const nameY = v[1] + (i === 0 ? -20 : 28);
      const name = g.append("text")
        .attr("x", v[0])
        .attr("y", nameY)
        .attr("text-anchor", "middle")
        .attr("class", "ternary-corner")
        .attr("fill", ctx.color(cs[i].party))
        .text(cs[i].name);
      const emblem = !publication && !ctx.chartOptions.ternaryFocus && partyEmblemURL(cs[i].party, ctx.state.e);
      if (emblem) g.append("image").attr("href", emblem)
        .attr("x", v[0] - name.node().getComputedTextLength()/2 - 17)
        .attr("y", nameY - 12).attr("width", 13).attr("height", 13);
      g.append("text")
        .attr("x", v[0])
        .attr("y", v[1] + (i === 0 ? -7 : 43))
        .attr("text-anchor", "middle")
        .attr("class", "ternary-tick")
        .text(cs[i].party + " 100%");
    });
    const nodes = rs.map((r) => {
      const ps = cs.map(
          (c) => r.candidates.find((x) => x.name === c.name)?.votes || 0,
        ),
        sum = ctx.d3.sum(ps),
        [x, y] = point(...ps.map((v) => v / sum));
      return { r, key: ctx.keyOf(r), x, y };
    });
    if (ctx.chartOptions.ternaryReferences) {
      const center = point(1 / 3, 1 / 3, 1 / 3);
      for (let i = 0; i < 3; i++) {
        const equal = [0.5, 0.5, 0.5];
        equal[i] = 0;
        const edge = point(...equal);
        g.append("path")
          .attr("class", "ternary-equal-line")
          .attr("d", "M" + vs[i].join(",") + "L" + edge.join(","))
          .attr("fill", "none")
          .attr("stroke", "#7a8a96")
          .attr("stroke-dasharray", "4 4")
          .attr("stroke-width", 1)
          .attr("vector-effect", "non-scaling-stroke");
      }
      g.append("circle")
        .attr("cx", center[0])
        .attr("cy", center[1])
        .attr("r", 4)
        .attr("fill", "none")
        .attr("stroke", "#172331");
      const index = cs.findIndex(
          (c) => c.name === ctx.chartOptions.referenceCandidate,
        ),
        t = ctx.chartOptions.referenceShare / 100,
        others = [0, 1, 2].filter((i) => i !== index),
        a = [0, 0, 0],
        b = [0, 0, 0];
      a[index] = b[index] = t;
      a[others[0]] = 1 - t;
      b[others[1]] = 1 - t;
      const pa = point(...a),
        pb = point(...b);
      g.append("path")
        .attr("class", "ternary-share-reference")
        .attr("d", "M" + pa.join(",") + "L" + pb.join(","))
        .attr("stroke", ctx.color(cs[index].party))
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "7 3")
        .attr("vector-effect", "non-scaling-stroke");
      g.append("text")
        .attr("class", "ternary-reference-label")
        .attr("x", (pa[0] + pb[0]) / 2)
        .attr("y", (pa[1] + pb[1]) / 2 - 8)
        .attr("text-anchor", "middle")
        .attr("fill", ctx.color(cs[index].party))
        .attr("font-size", 12)
        .text(
          ctx.chartOptions.referenceCandidate +
            " " +
            ctx.chartOptions.referenceShare +
            "%",
        );
    }
    // Constant-share segments, cyclically projected onto the three scales.
    // The viewport clips the guides in exactly the same space as the points.
    const focus = nodes.find(d => d.key === ctx.state.key);
    const projections = g.append("g").attr("class","ternary-projections").attr("pointer-events","none");
    const guides = cs.map(c=>projections.append("path")
      .attr("data-candidate",c.name).attr("fill","none").attr("stroke",ctx.color(c.party))
      .attr("stroke-dasharray","5 3").attr("stroke-opacity",.95)
      .attr("stroke-width",1.6).attr("vector-effect","non-scaling-stroke"));
    let displayShares, lastPoint;
    function project(d) {
      if (lastPoint === d && d) return;
      lastPoint = d;
      projections.attr("display",d ? null : "none");
      if (d) cs.forEach((c,i) => {
        const fraction = ctx.shareOf(d.r,c.name) / 100;
        const target = point(...cs.map((_,j)=> j===i ? fraction : j===(i+1)%3 ? 1-fraction : 0));
        guides[i].attr("d","M"+d.x+","+d.y+"L"+target.join(",")).attr("data-share",fraction*100);
      });
      svg.selectAll(".ternary-axis-key text").each(function(_,i) {
        const c = cs[[1,0,2][i]];
        this.textContent = c.name+" "+["↙","↑","↘"][i] + (d && cw>660 && !displayShares ? "  "+ctx.pct(ctx.shareOf(d.r,c.name)) : "");
      });
      displayShares?.(d);
    }
    const dots = g
      .selectAll(".ternary-dot")
      .data(nodes)
      .join("circle")
      .attr("class", "ternary-dot")
      .classed("mark-selected", (d) => d.key === ctx.state.key)
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("fill", (d) => ctx.color(d.r.candidates[0].party))
      .attr("r", (d) =>
        d.key === ctx.state.key ? 8 : rs.length > 50 ? 3.5 : 6,
      )
      .attr("stroke", (d) => (d.key === ctx.state.key ? "#142b48" : "none"))
      .attr("stroke-width", 1)
      .attr("fill-opacity", (d) =>
        ctx.state.brushed.length && !ctx.state.brushed.includes(d.key)
          ? 0.12
          : 0.65,
      );
    ctx.wireChart(dots);
    if (nodes.length && ctx.chartOptions.densityMode !== "hexbin") {
      const balanced = ctx.d3.least(nodes, (d) =>
        ctx.d3.sum(
          d.r.candidates.slice(0, 3),
          (c) => ((c.votes / d.r.total) * 100 - 100 / 3) ** 2,
        ),
      );
      g.append("circle")
        .attr("class", "balanced-marker")
        .attr("cx", balanced.x)
        .attr("cy", balanced.y)
        .attr("r", 9)
        .attr("fill", "none")
        .attr("stroke", "#172331")
        .attr("stroke-width", 1.5)
        .attr("pointer-events", "none");
    }
    if (ctx.chartOptions.ternaryExtremes && nodes.length) {
      for (const c of cs) {
        const best = ctx.d3.greatest(nodes, (d) => ctx.shareOf(d.r, c.name));
        const marker = g
          .append("circle")
          .datum(best)
          .attr("class", "ternary-extreme")
          .attr("cx", best.x)
          .attr("cy", best.y)
          .attr("r", 7)
          .attr("fill", "none")
          .attr("stroke", ctx.color(c.party))
          .attr("stroke-width", 1.5)
          .attr("vector-effect", "non-scaling-stroke");
        ctx.wireChart(marker);
      }
    }
    let brushNodes = nodes,
      brushExtent = [
        [vs[1][0] - 10, top - 10],
        [vs[2][0] + 10, top + th + 10],
      ];
    if (ctx.chartOptions.ternaryFocus && nodes.length) {
      // Fit the central data region inside a deliberate plotting area. The legend
      // and overview keep their own gutters; the original simplex remains intact.
      const gutter = !publication && cw >= 950 ? 210 : 25,
        endGutter = !publication && cw >= 950 ? 120 : 25,
        plotWidth = cw - gutter - endGutter,
        xs = nodes.map((d) => d.x).sort((a,b) => a-b),
        ys = nodes.map((d) => d.y).sort((a,b) => a-b);
      let k = Math.max(1.35, Math.min(3.2,
        plotWidth / Math.max(side * .28, ctx.d3.quantileSorted(xs,.96) - ctx.d3.quantileSorted(xs,.04)),
        (bottom - top - 15) / Math.max(th * .28, ctx.d3.quantileSorted(ys,.96) - ctx.d3.quantileSorted(ys,.04))));
      const meanX = ctx.d3.mean(nodes, (d) => d.x),
        meanY = ctx.d3.mean(nodes, (d) => d.y),
        targetX = gutter + plotWidth / 2,
        targetY = top + (bottom - top) / 2;
      let tx = targetX - k * meanX,
        ty = targetY - k * meanY;
      const selected = nodes.find((d) => d.key === ctx.state.key);
      if (selected) {
        const px = selected.x * k + tx,
          py = selected.y * k + ty;
        tx += Math.max(48, Math.min(cw - 48, px)) - px;
        ty += Math.max(top + 25, Math.min(bottom - 20, py)) - py;
      }
      baseK = k;
      baseX = tx;
      baseY = ty;
      k *= camera[0];
      tx = tx * camera[0] + camera[1] * cw;
      ty = ty * camera[0] + camera[2] * ch;
      g.attr("transform", `translate(${tx},${ty}) scale(${k})`);
      g.selectAll(".ternary-tick").style("font-size", 12 / k + "px");
      g.selectAll(".ternary-scale-tick").each(function () {
        const sx = Math.max(60, Number(this.getAttribute("x")) * k + tx),
          sy = Number(this.getAttribute("y")) * k + ty;
        if (sy < top + 10 || sy > ch - 65 || sx > cw - 60)
          this.setAttribute("display", "none");
        else {
          this.setAttribute("x", (sx - tx) / k);
          this.setAttribute("y", (sy - ty) / k);
          this.setAttribute("text-anchor", "end");
        }
      });
      g.selectAll(".ternary-corner").style("font-size", 16 / k + "px");
      g.selectAll(".ternary-reference-label")
        .style("font-size", 12 / k + "px")
        .style("stroke-width", 3 / k + "px");
      g.selectAll(".ternary-extreme").attr("r", 7 / k);
      g.selectAll(".balanced-marker")
        .attr("r", 9 / k)
        .attr("stroke-width", 1.5 / k);
      dots
        .attr("r", (d) => (d.key === ctx.state.key ? 8 : 4.5) / k)
        .attr("stroke-width", 1 / k);
      brushNodes = nodes.map((d) => ({
        ...d,
        x: d.x * k + tx,
        y: d.y * k + ty,
      }));
      brushExtent = [
        [25, top - 15],
        [cw - 25, bottom],
      ];
      const mini = svg
        .append("g")
        .attr("class", "ternary-overview")
        .attr("role", "button")
        .attr("tabindex", 0)
        .attr("aria-label", (compact ? "完整座標" : "完整三方座標") + "，查看完整三角形，不改變分析範圍")
        .on("click", () => {
          ctx.chartOptions.ternaryFocus = false;
          ctx.ternaryCamera = [1, 0, 0];
          ctx.updateUI();
        })
        .on("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            ctx.chartOptions.ternaryFocus = false;
            ctx.ternaryCamera = [1, 0, 0];
            ctx.updateUI();
          }
        })
        .attr("transform", `translate(${cw - (compact ? 68 : 100)},${top + 5}) scale(${compact ? .72 : 1})`);
      mini
        .append("path")
        .attr("d", "M35,0L0,61L70,61Z")
        .attr("fill", "#fff")
        .attr("stroke", "#9daab5");
      const mx = (x) =>
          Math.max(
            0,
            Math.min(70, (((x - tx) / k - (cx - side / 2)) / side) * 70),
          ),
        my = (y) => Math.max(0, Math.min(61, (((y - ty) / k - top) / th) * 61)),
        x0 = mx(25),
        x1 = mx(cw - 25),
        y0 = my(top - 15),
        y1 = my(bottom);
      mini
        .append("rect")
        .attr("x", x0)
        .attr("y", y0)
        .attr("width", Math.max(0, x1 - x0))
        .attr("height", Math.max(0, y1 - y0))
        .attr("fill", "none")
        .attr("stroke", "#956b33")
        .attr("stroke-dasharray", "3 2");
      mini
        .append("text")
        .attr("x", 35)
        .attr("y", 78)
        .attr("text-anchor", "middle")
        .attr("class", "ternary-tick")
        .text(compact ? "完整座標" : "完整三方座標");
    }
    if (!ctx.chartOptions.ternaryFocus) {
      const [k, x, y] = camera;
      g.attr("transform", `translate(${x * cw},${y * ch}) scale(${k})`);
      g.selectAll("text").each(function () {
        this.style.fontSize =
          parseFloat(getComputedStyle(this).fontSize) / k + "px";
      });
      brushNodes = nodes.map((d) => ({
        ...d,
        x: d.x * k + x * cw,
        y: d.y * k + y * ch,
      }));
    }
    svg.attr("data-ternary-scale", baseK * camera[0]);
    // Only occupy the margin outside the triangular coordinate system.
    const panelWidth = Math.min(250,cw*.17);
    const k = baseK*camera[0], originX = (baseX+cx*baseK)*camera[0]+camera[1]*cw;
    const originY = (baseY+top*baseK)*camera[0]+camera[2]*ch;
    const leftEdge = originX - Math.min(side*k/2,(top+260-originY)/Math.sqrt(3));
    const canRead = !ctx.dualMode && !publication && cw>=1120 && bottom-top>=285 &&
      !ctx.state.brushEnabled && leftEdge>panelWidth+85 && ctx.chartOptions.densityMode!=="hexbin";
    if (canRead) {
      const panel = svg.append("g").attr("class","ternary-comparison").attr("pointer-events","none")
        .attr("transform","translate("+Math.round(cw*.03)+","+(top+32)+")");
      const place = panel.append("text").attr("class","ternary-place");
      const caption = panel.append("text").attr("y",25).attr("class","ternary-caption");
      const rows = cs.map((c,i)=>{
        const row=panel.append("g").attr("transform","translate(0,"+(70+i*56)+")");
        row.append("text").attr("class","ternary-name").attr("x", 22).text(c.name);
        const emblem = partyEmblemURL(c.party, ctx.state.e);
        if (emblem) row.append("image").attr("href", emblem)
          .attr("y", -14).attr("width", 17).attr("height", 17);
        const value=row.append("text").attr("class","ternary-share").attr("x",panelWidth).attr("text-anchor","end");
        row.append("rect").attr("y",10).attr("width",panelWidth).attr("height",6).attr("fill","var(--line)");
        const bar=row.append("rect").attr("y",10).attr("height",6).attr("fill",ctx.color(c.party));
        const national=panelWidth*c.votes/ctx.records["00000/000"].total;
        const marker=row.append("path").attr("d","M"+national+",6v14").attr("stroke","var(--ink)").attr("stroke-width",1.5);
        return {value,bar,marker};
      });
      displayShares = d=>{
        const r = d?.r || ctx.records["00000/000"];
        place.text(d ? ctx.areaName(r,true) : "全國得票率");
        caption.text(d ? (d === focus ? "固定查看" : "游標讀數") + "　·　細線為全國" : "指向任一點，與全國對照");
        rows.forEach(({value,bar,marker},i)=>{
          const v=ctx.shareOf(r,cs[i].name);
          value.text(ctx.pct(v));
          bar.attr("width",panelWidth*v/100);
          marker.attr("visibility",d?"visible":"hidden");
        });
      };
    }
    project(focus);
    if (!publication) {
      const shown = brushNodes.filter(d => d.x>=25 && d.x<=cw-25 && d.y>=top-15 && d.y<=bottom);
      bindPointPicker(ctx, dots, new Set(shown.map(d=>d.key)));
      let current = focus;
      dots.on("pointermove.projection",function(e){
        const picked=pointTarget(e,this).__data__;
        if(current!==picked) project(current=picked);
      }).on("pointerleave.projection",()=>project(current=focus));
    }
    const visibleCount = brushNodes.filter(
      (d) => d.x >= 25 && d.x <= cw - 25 && d.y >= top - 15 && d.y <= bottom,
    ).length;
    if (ctx.state.brushEnabled && !publication)
      ctx.attachTernaryBrush(svg, brushNodes, brushExtent);
    // Annotations live in screen coordinates so zooming never clips or shrinks their text.
    const inView = (d) => d && d.x >= 25 && d.x <= cw - 25 && d.y >= top + 8 && d.y <= bottom - 8,
      annotated = [], selectedNode = brushNodes.find((d) => d.key === ctx.state.key);
    if (inView(selectedNode)) annotated.push({ ...selectedNode, label: ctx.areaName(selectedNode.r, true) });
    const balancedNode = ctx.d3.least(brushNodes, (d) => ctx.d3.sum(d.r.candidates.slice(0, 3), (c) => ((c.votes / d.r.total) * 100 - 100 / 3) ** 2));
    if (inView(balancedNode) && !annotated.some((n) => n.key === balancedNode.key))
      annotated.push({ ...balancedNode, label: ctx.areaName(balancedNode.r) + " · 最接近均勢" });
    const extremes = cs.map(c => {
      const d = ctx.d3.greatest(brushNodes, n => ctx.shareOf(n.r, c.name));
      return d ? { ...d, candidate: c.name, label: ctx.areaName(d.r, true) + " · " + c.name + " " + ctx.pct(ctx.shareOf(d.r, c.name)) } : null;
    }).filter(Boolean);
    if (!publication) ctx.ternaryObservations = [
      ...(balancedNode ? [{ key: balancedNode.key, label: ctx.areaName(balancedNode.r, true) + " · 最接近三方均勢" }] : []),
      ...extremes.map(({ key, label }) => ({ key, label })),
    ];
    if (ctx.chartOptions.ternaryExtremes) {
      for (const extreme of extremes) {
        if (inView(extreme) && !annotated.some(n => n.key === extreme.key)) annotated.push(extreme);
      }
    }
    ctx.drawCallouts(svg, compact ? annotated.slice(0, 1) : annotated, { left: 26, right: cw - 26, top: top + 12, bottom: bottom - 10,
      obstacles: [
        ...brushNodes.filter(inView).map(d=>({x:d.x-4,y:d.y-4,w:8,h:8})),
        ...(ctx.chartOptions.ternaryFocus ? [{ x: cw - (compact ? 78 : 112), y: top, w: compact ? 68 : 100, h: compact ? 67 : 90 }] : []),
        ...(canRead ? [{x:0,y:top,w:panelWidth+cw*.03,h:240}] : [])
      ],
    }, "ternary-screen-callouts");
    svg
      .attr("data-visible-count", visibleCount)
      .attr("data-total-count", nodes.length);
    if (publication) return nodes;
    svg.attr("data-focus", String(ctx.chartOptions.ternaryFocus));
    if (oldContent && oldFocus !== String(ctx.chartOptions.ternaryFocus) && motionDuration()) {
      const targetTransform = g.attr("transform");
      g.attr("transform", oldContent);
      animateMotion(svg.select(".ternary-screen-callouts").node(), "annotations", [{opacity:0},{opacity:1}], "layout");
      if (!ctx.chartOptions.ternaryFocus && oldMini) {
        oldMini.setAttribute("pointer-events","none");
        svg.node().append(oldMini);
        animateMotion(oldMini, "minimap", [{opacity:1},{opacity:0}], "layout")?.finished.then(() => oldMini.remove()).catch(() => {});
      }
      const viewport=svg.select(".ternary-overview rect");
      const updateMini=()=>{
        if(viewport.empty())return;
        const m=g.node().transform.baseVal.consolidate()?.matrix;
        if(!m)return;
        const mx=x=>Math.max(0,Math.min(70,((x-m.e)/m.a-(cx-side/2))/side*70));
        const my=y=>Math.max(0,Math.min(61,((y-m.f)/m.d-top)/th*61));
        const x0=mx(25),x1=mx(cw-25),y0=my(top-15),y1=my(bottom);
        viewport.attr("x",x0).attr("y",y0).attr("width",Math.max(0,x1-x0)).attr("height",Math.max(0,y1-y0));
      };
      const clipParent=g.node().parentNode;
      clipParent.setAttribute("clip-path","url(#"+clipId+")");
      let readable=[];
      const finalScale=baseK*camera[0];
      const syncCamera=()=>{
        updateMini();
        const scale=g.node().transform.baseVal.consolidate()?.matrix.a || 1;
        for(const item of readable) {
          if(item.radius!==null)item.node.setAttribute("r",item.radius/scale);
          if(item.font!==null)item.node.style.fontSize=item.font/scale+"px";
        }
      };
      updateMini();
      g.transition("camera").duration(motionDuration("layout")).ease(ctx.d3.easeCubicInOut)
        .on("start.readability",()=>{
          readable=g.selectAll("circle,text").nodes().map(node=>({node,
            radius:node.tagName==="circle"?+node.getAttribute("r")*finalScale:null,
            font:node.tagName==="text"?parseFloat(getComputedStyle(node).fontSize)*finalScale:null}));
          syncCamera();
        })
        .attr("transform",targetTransform).tween("minimap",()=>syncCamera)
        .on("end.clip",()=>{if(!ctx.chartOptions.ternaryFocus && camera.every((v,i)=>v===(i?0:1)))clipParent.removeAttribute("clip-path");});
    }
    ctx.$("#legend").innerHTML =
      '<div class="legend-title">三方得票率</div><div class="legend-foot">' +
      (ctx.chartOptions.ternaryReferences
        ? "虛線表示兩兩等票及指定得票率。"
        : "") +
      "</div>";
    ctx.$("#view-description").textContent =
      (ctx.chartOptions.ternaryFocus
        ? "三方點群局部放大 · 顯示 " +
          visibleCount +
          "／" +
          nodes.length +
          " 地區"
        : "三方競爭") + " · 點選地區查看完整結果";
    ctx.$("#chart-coordinate").textContent = "TERNARY / VOTE SHARE";
    if (!ctx.state.brushEnabled) {
      let sizes = [], symbols = [], gestureMoved = false;
      const zoom = ctx.d3
        .zoom()
        .scaleExtent([1, 6])
        .extent([
          [25, top - 15],
          [cw - 25, bottom],
        ])
        .filter((ev) => !ev.target.closest(".ternary-overview") && !ev.button && (ev.type !== "wheel" || ev.ctrlKey))
        .clickDistance(5)
        .on("start", () => {
          g.interrupt("camera");
          gestureMoved = false;
          sizes = g
            .selectAll("text,circle")
            .nodes()
            .map((node) => ({
              node,
              font:
                node.tagName === "text"
                  ? parseFloat(getComputedStyle(node).fontSize) * camera[0]
                  : null,
              radius:
                node.tagName === "circle"
                  ? +node.getAttribute("r") * camera[0]
                  : null,
            }));
          symbols = g.selectAll(".accessible-symbol").nodes().map((node) => ({ node, radius: +node.dataset.symbolRadius * camera[0], party: node.__data__.r.candidates[0].party }));
          svg
            .selectAll(".ternary-overview,.ternary-screen-callouts,.ternary-comparison")
            .attr("visibility", "hidden");
          ctx.$("#map-tooltip").hidden = true;
        })
        .on("zoom", (ev) => {
          gestureMoved = true;
          const t = ev.transform;
          ctx.ternaryCamera = [t.k, t.x / cw, t.y / ch];
          g.attr(
            "transform",
            `translate(${baseX * t.k + t.x},${baseY * t.k + t.y}) scale(${baseK * t.k})`,
          );
          for (const item of sizes) {
            if (item.font !== null)
              item.node.style.fontSize = item.font / t.k + "px";
            if (item.radius !== null)
              item.node.setAttribute("r", item.radius / t.k);
          }
          for (const item of symbols) item.node.setAttribute("d", partySymbolPath(item.radius / t.k, item.party));
        })
        .on("end", () => {
          // A pointer press alone must leave marks mounted until their click fires.
          // Rebuilding here would remove the click target before pointerup/click.
          if (gestureMoved) ctx.updateUI();
          else svg.selectAll(".ternary-overview,.ternary-screen-callouts,.ternary-comparison").attr("visibility", null);
        });
      svg
        .call(zoom)
        .property(
          "__zoom",
          ctx.d3.zoomIdentity
            .translate(camera[1] * cw, camera[2] * ch)
            .scale(camera[0]),
        )
        .on("dblclick.zoom", null);
      ctx.ternaryZoomAction = (action) => {
        if (action === "reset") {
          ctx.ternaryCamera = [1, 0, 0];
          ctx.updateUI();
        } else
          svg
            .transition()
            .duration(ctx.duration() ? 180 : 0)
            .call(zoom.scaleBy, action === "in" ? 1.4 : 1 / 1.4);
      };
    } else ctx.ternaryZoomAction = null;
  }

  function attachTernaryBrush(svg, nodes, extent) {
    const brush = ctx.d3
      .brush()
      .extent(extent)
      .on("end", (ev) => {
        if (!ev.sourceEvent || !ev.selection) return;
        const [[x0, y0], [x1, y1]] = ev.selection;
        ctx.state.brushed = nodes
          .filter((n) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1)
          .map((n) => n.key);
        ctx.state.key = "";
        ctx.state.brushEnabled = false;
        ctx.updateUI();
        ctx.toast(
          ctx.state.brushed.length
            ? "已框選 " + ctx.state.brushed.length + " 個地區；可切回地理檢視。"
            : "此範圍沒有資料點",
        );
      });
    svg.append("g").attr("class", "ternary-brush").call(brush);
  }
}
