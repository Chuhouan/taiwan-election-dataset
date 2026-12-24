import "../styles/v6-stat.css";
import { candidatePortrait } from "../ui/candidate-portraits.js";
import { bindPointPicker, pointTarget } from "../charts/point-picking.js";
import { partyEmblemURL } from "../ui/party-emblems.js";
import { motionDuration, animateMotion } from "../core/motion.js";
import { partySymbolPath } from "./party-symbols.js";
/** src/charts/ternary.js — explicit visualization service dependencies. */
export function install(ctx) {
  Object.assign(ctx, { drawTernary, attachTernaryBrush });
  function drawTernary(target = null, dimensions = null, publication = false) {
    if (!publication && ctx.chartOptions.ternaryAuto) ctx.chartOptions.ternaryFocus = false;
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
    svg.node().replaceChildren();
    const camera = ctx.ternaryCamera || [1, 0, 0];
    const focusedTicks=[];
    let baseK = 1,
      baseX = 0,
      baseY = 0;
    ctx.altMode = "ternary";
    const cs = ctx.records["00000/000"].candidates,
      rs = ctx.scoped(),
      top = publication ? 35 : ctx.chartToolsBottom() + (ctx.dualMode ? 45 : ctx.atlasDesktop?.matches ? 49 : 42),
      bottom = ch - (!publication && ctx.dualMode
        ? (ctx.chartOptions.ternaryFocus ? 55 : 71)
        : (ctx.chartOptions.ternaryFocus ? 32 : 56)),
      compact = !publication && ctx.dualMode && cw < 510,
      side = Math.min(
        cw - 120,
        (Math.max(100, bottom - top - 25) * 2) / Math.sqrt(3),
      ),
      th = (side * Math.sqrt(3)) / 2,
      cx = !publication && ctx.atlasDesktop?.matches && !ctx.dualMode && !ctx.chartOptions.ternaryFocus && cw>=920
        ? Math.max(cw/2,Math.min(cw*.61,cw-side/2-125)) : cw/2;
    const desktop = !publication && ctx.atlasDesktop?.matches;
    const portraits = desktop && !ctx.dualMode && cw >= 920;
    function portrait(parent, i, x, y, size) {
      const src = document.createElement("template");
      src.innerHTML = candidatePortrait(cs[i].name,ctx.state.e);
      const href=src.content.firstElementChild?.getAttribute("src");
      if (!href) return;
      const id="ternary-face-"+i;
      svg.append("defs").append("clipPath").attr("id",id).append("circle")
        .attr("cx",x).attr("cy",y).attr("r",size/2);
      parent.append("image").attr("class","ternary-face").attr("href",href)
        .attr("x",x-size/2).attr("y",y-size/2).attr("width",size).attr("height",size)
        .attr("preserveAspectRatio","xMidYMid slice").attr("clip-path","url(#"+id+")")
        .on("error",function(){ctx.d3.select(this).on("error",null).attr("href","./candidate-art/default.svg")});
    }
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
      .attr("stroke", "var(--line)").attr("vector-effect","non-scaling-stroke");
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
    // 5% subdivision in the magnified coordinate system, 10% at full scale.
    const divisions = ctx.chartOptions.ternaryFocus && th >= 200 ? 20 : 10;
    for (let i = 1; i < divisions; i++) {
      const t = i / divisions, minor = divisions === 20 && i % 2;
      [
        [point(t, 0, 1 - t), point(t, 1 - t, 0)],
        [point(0, t, 1 - t), point(1 - t, t, 0)],
        [point(0, 1 - t, t), point(1 - t, 0, t)],
      ].forEach((p) =>
        g
          .append("path")
          .attr("d", "M" + p.map((v) => v.join(",")).join("L"))
          .attr("stroke", "var(--ink-2)").attr("stroke-opacity", minor ? .13 : .24)
          .attr("stroke-dasharray", minor ? "1 4" : null).attr("vector-effect","non-scaling-stroke")
          .attr("stroke-width", 0.8),
      );
      if (minor) continue;
      if (!ctx.chartOptions.ternaryFocus && side>=310 && i%2===0) {
        // Same direction as the constant-share projection on each edge.
        for (const [candidate, [x,y], dx, dy, anchor] of [
          [1, point(0,t,1-t), 0, 17, "middle"],
          [2, point(1-t,0,t), 9, 4, "start"],
        ]) g.append("text").attr("class","ternary-tick ternary-edge-value")
          .attr("x",x+dx).attr("y",y+dy).attr("text-anchor",anchor)
          .attr("style","fill:"+ctx.color(cs[candidate].party)).text(Math.round(t*100)+"%");
      }
      g.append("text")
        .attr("style","fill:"+ctx.color(cs[0].party))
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
      const nameY = v[1] + (i === 0 ? -23 : 28);
      if (portraits && !ctx.chartOptions.ternaryFocus && camera[0]===1)
        portrait(g,i,v[0]+(i===2?65:-73),nameY+1,36);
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
          focusedTicks.push({x:sx-34,y:sy-13,w:36,h:17});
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
      // Reuse the original simplex before magnification to show clipped observations.
      // A single path per party avoids hundreds of redundant nodes on redraw.
      const miniX = d => (d.x - cx + side/2) * 70 / side;
      const miniY = d => (d.y - top) * 61 / th;
      for (const [party, group] of ctx.d3.group(nodes,d=>d.r.candidates[0].party)) {
        mini.append("path").attr("class","overview-observations").attr("pointer-events","none")
          .attr("d",group.map(d=>"M"+miniX(d)+","+miniY(d)+"h.1").join(""))
          .attr("stroke",ctx.color(party)).attr("opacity",.64)
          .attr("stroke-linecap","round").attr("stroke-width",nodes.length>50 ? 1.7 : 2.4);
      }
      if (focus) mini.append("circle").attr("cx",miniX(focus)).attr("cy",miniY(focus))
        .attr("r",3).attr("fill","none").attr("stroke","var(--ink)").attr("pointer-events","none");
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
    // The benchmark is a separate national ballot, never an observation or a bin.
    const national=ctx.records["00000/000"];
    const [nx,ny] = point(...cs.map(c=>c.votes/national.total));
    if (desktop && nodes.length) {
      const k=baseK*camera[0];
      const anchor=g.append("g").attr("class","ternary-national")
        .attr("transform","translate("+nx+","+ny+")")
        .attr("pointer-events","none").attr("aria-label","全臺得票率基準");
      anchor.append("path").attr("transform","scale("+(1/k)+")")
        .attr("d","M0,-8L8,0L0,8L-8,0Z");
      anchor.append("title").text(cs.map(c=>c.name+" "+ctx.pct(c.votes/national.total*100)).join(" · "));
    }
    // Grow the results column only in the clear margin to the left of the simplex.
    // On pan/zoom the data always take priority.
    const panelWidth = Math.max(210, Math.min(275, cw * .185));
    const panelX = Math.round(cw*.035), panelY = top + 14;
    const rowH = Math.max(55, Math.min(92, (bottom-panelY-54)/3));
    const panelBottom = panelY + 54 + rowH * 3;
    const k = baseK*camera[0], originX = (baseX+cx*baseK)*camera[0]+camera[1]*cw;
    const originY = (baseY+top*baseK)*camera[0]+camera[2]*ch;
    const leftEdge = originX - Math.min(side*k/2,(panelBottom-originY)/Math.sqrt(3));
    const canRead = !ctx.dualMode && !publication && cw>=1070 && panelBottom<=bottom + 1 &&
      !ctx.state.brushEnabled && leftEdge>panelWidth+panelX+48;
    const flankX = panelX + panelWidth + 24;
    const flankWidth = Math.min(165, leftEdge-flankX-30);
    const flankY = panelY+14;
    // The three rows end at 3h + 47. Reserve a measured footer for the
    // zoom control without dropping the entire distribution at 720px.
    const footer = ch < 400 ? 110 : 118;
    const flankH = rowH;
    const flank = canRead && desktop && camera[0]===1 && !camera[1] && !camera[2] &&
      !ctx.chartOptions.ternaryFocus && flankWidth>=100 && flankH>=55 && nodes.length>=10;
    let locateShare;
    if (flank) {
      const panel=svg.append("g").attr("class","ternary-histograms")
        .attr("transform","translate("+flankX+","+flankY+")").attr("pointer-events","none");
      panel.append("text").attr("font-size",17).attr("font-weight",650).text("地區分布");
      panel.append("text").attr("y",23).attr("class","caption").text("每格 5 個百分點");
      const bins = cs.map(c=>ctx.d3.bin().domain([0,100]).thresholds(ctx.d3.range(5,100,5))(
        nodes.map(d=>ctx.shareOf(d.r,c.name)).filter(Number.isFinite)));
      const peak = Math.max(1,...bins.flat().map(b=>b.length));
      const markers=bins.map((series,i)=>{
        const row=panel.append("g").attr("transform","translate(0,"+(33+i*flankH)+")");

        row.selectAll("rect").data(series).join("rect").attr("fill",ctx.color(cs[i].party))
          .attr("x",(_,j)=>flankWidth*j/20).attr("width",flankWidth/20-1.5).attr("rx",1.5)
          .attr("y",b=>flankH-6-(flankH-28)*b.length/peak).attr("height",b=>(flankH-28)*b.length/peak);
        row.append("path").attr("stroke","var(--rule)").attr("d","M0,"+(flankH-5)+"h"+flankWidth);
        return row.append("line").attr("stroke","var(--pen)").attr("stroke-width",1.5)
          .attr("y1",21).attr("y2",flankH-4);
      });
      [0,50,100].forEach((v,i)=>panel.append("text").attr("class","caption")
        .attr("text-anchor",["start","middle","end"][i]).attr("x",flankWidth*v/100).attr("y",3*flankH+47).text(v+"%"));
      locateShare = (index,share)=>markers[index].attr("x1",flankWidth*share/100).attr("x2",flankWidth*share/100);
    }
    if (canRead) {
      const panel = svg.append("g").attr("class","ternary-comparison")
        .attr("pointer-events","none").attr("transform","translate("+panelX+","+panelY+")");
      const place = panel.append("text").attr("y",18).attr("class","ternary-place");
      const caption = panel.append("text").attr("y",42).attr("class","ternary-caption");

      const photo = portraits && !ctx.chartOptions.ternaryFocus ? 0 : Math.round(Math.min(rowH*.60,48)), textX = photo ? photo+12 : 0;
      const binned = ctx.chartOptions.densityMode==="hexbin";
      if (desktop) {
        const key=panel.append("g").attr("class","ternary-national")
          .attr("transform","translate("+(panelWidth-76)+",11)");
        key.append("path").attr("d","M0,-6L6,0L0,6L-6,0Z");
        key.append("text").attr("x",12).attr("y",5).attr("class","ternary-caption").text("全臺基準");
      }
      const rows = cs.map((c,i)=>{
        const row=panel.append("g").attr("transform","translate(0,"+(54+i*rowH)+")");
        const color=ctx.color(c.party), clip=clipId+"-portrait-"+i, y=rowH*.34;
        if (photo) {
        const source=document.createElement("template");
        source.innerHTML=candidatePortrait(c.name,ctx.state.e);
        defs.append("clipPath").attr("id",clip).append("circle")
          .attr("cx",photo/2).attr("cy",y).attr("r",photo/2);
        row.append("image").attr("href",source.content.firstElementChild?.getAttribute("src"))
          .attr("clip-path","url(#"+clip+")").attr("preserveAspectRatio","xMidYMid slice")
          .attr("width",photo).attr("height",photo).attr("y",y-photo/2)
          .on("error",function(){ctx.d3.select(this).on("error",null).attr("href","./candidate-art/default.svg")});
        }
        const emblem = partyEmblemURL(c.party,ctx.state.e);
        if (emblem) row.append("image").attr("href",emblem).attr("x",textX)
          .attr("y",y-17).attr("width",16).attr("height",16);
        row.append("text").attr("class","ternary-name").attr("y",y-3)
          .attr("x",textX + (emblem ? 22 : 0)).text(c.name);
        const note=row.append("text").attr("class","ternary-benchmark").attr("x",textX).attr("y",y+17);
        const share=row.append("text").attr("class","ternary-share")
          .attr("x",panelWidth).attr("y",y-2).attr("text-anchor","end");
        const value=share.append("tspan");
        share.append("tspan").attr("class","ternary-unit").text("%");
        const diff=row.append("text").attr("class","ternary-delta")
          .attr("x",panelWidth).attr("y",y+17).attr("text-anchor","end");
        const barY = rowH*.84;
        row.append("rect").attr("y",barY).attr("width",panelWidth).attr("height",3).attr("fill","var(--line)");
        const bar=row.append("rect").attr("y",barY).attr("height",3).attr("fill",color);
        const pct=100*c.votes/national.total;
        const marker=row.append("path").attr("d","M"+(panelWidth*pct/100)+","+(barY-3)+"v9")
          .attr("stroke","var(--ink)").attr("stroke-width",1.3);
        return {value,bar,marker,note,diff,pct};
      });
      displayShares = d=>{
        const r = d?.r || national;
        place.text(d?.aggregate || (d ? ctx.areaName(r,true) : "全國得票率"));
        const size = Math.min(21,(panelWidth-94)/Math.max(1,place.text().replace(/ /g,"").length));
        place.style("font-size",Math.max(13,size)+"px");
        panel.select("g.ternary-national").attr("visibility",place.text().length>8?"hidden":null);
        caption.text(d?.aggregate ? "合計 "+ctx.fmt(r.total)+" 有效票 · 細線為全國" :
          d ? (d === focus ? "固定查看" : "游標讀數") + "　·　細線為全國得票率" :
          binned ? "指向任一格，查看合計得票率" : "指向任一點，與全國對照");
        rows.forEach(({value,bar,marker,note,diff,pct},i)=>{
          const v=d?.shares?.[i] ?? ctx.shareOf(r,cs[i].name);
          locateShare?.(i,v);
          value.text(v.toFixed(2));
          note.text(d ? ctx.pct(pct) : ctx.fmt(cs[i].votes)+" 票");
          const delta = Number((v-pct).toFixed(2));
          diff.text(d ? (delta>0 ? "+" : "")+delta.toFixed(2)+" 個百分點" : "");
          bar.attr("width",panelWidth*v/100);
          marker.attr("visibility",d?"visible":"hidden");
        });
      };
      if (binned) {
        // Hexagons are added by the density renderer after the axes. Listen on
        // the parent so this also works after zooming or changing the weights.
        g.on("pointerover.bin",function(ev) {
          const bin=ev.target.closest(".hexbin-layer path")?.__data__;
          if(!bin?.nodes?.length) return;
          const total=ctx.d3.sum(bin.nodes,d=>d.r.total);
          if(!total) return;
          const shares=cs.map(c=>100*ctx.d3.sum(bin.nodes,d=>
            d.r.candidates.find(v=>v.name===c.name)?.votes)/total);
          displayShares({aggregate:bin.nodes.length+" 地區合計",r:{total},shares});
        }).on("pointerout.bin",ev=>{
          if(ev.target.closest(".hexbin-layer path")) displayShares(focus);
        });
      }
    }
    project(focus);
    if (!publication) {
      const shown = brushNodes.filter(d => d.x>=25 && d.x<=cw-25 && d.y>=top-15 && d.y<=bottom);
      bindPointPicker(ctx, dots, new Set(shown.map(d=>d.key)));
      let current = focus;
      dots.on("pointermove.projection",function(e){
        const picked=pointTarget(e,this).__data__;
        if(current!==picked) project(current=picked);
      }).on("pointerleave.projection",ev=>{
        if(!ev.relatedTarget?.matches?.(".ternary-dot"))project(current=focus);
      });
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
    if (!publication) {
      const outside = extremes.filter(n => !inView(n));
      if (selectedNode && !inView(selectedNode) && !outside.some(n=>n.key===selectedNode.key))
        outside.unshift({...selectedNode,label:"固定 · "+ctx.areaName(selectedNode.r,true)});
      let jump=ctx.$("#ternary-outside");
      if (!jump) {
        jump=document.createElement("select");
        jump.id="ternary-outside";
        jump.setAttribute("aria-label","畫外地區，選取後顯示完整三角形");
        ctx.$("#ternary-view-count").after(jump);
        jump.onchange=()=>{
          const key=jump.value;
          if (!key) return;
          ctx.chartOptions.ternaryAuto=false;
          ctx.chartOptions.ternaryFocus=false;
          ctx.ternaryCamera=[1,0,0];
          ctx.selectRegion(key,false);
        };
      }
      jump.hidden=!outside.length;
      jump.replaceChildren(new Option("畫外重點 "+outside.length,""),...outside.map(n=>new Option(n.label,n.key)));
      jump.title=outside.map(n=>n.label).join("、");
    }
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
        ...focusedTicks,
        ...(portraits && !ctx.chartOptions.ternaryFocus && camera[0]===1
          ? vs.slice(1).map(([x,y])=>({x:x-96,y:y+8,w:192,h:44})) : []),
        ...(flank?[{x:flankX-5,y:flankY-20,w:flankWidth+10,h:flankH*3+74}]:[]),
        { x: nx*baseK*camera[0]+baseX*camera[0]+camera[1]*cw-9,
          y: ny*baseK*camera[0]+baseY*camera[0]+camera[2]*ch-9,w:18,h:18 },
        ...(!ctx.chartOptions.ternaryFocus ? [1,2,3,4].flatMap(i=>{
          const t=i/5;
          return [point(0,t,1-t),point(1-t,0,t),point(t,1-t,0)].map(([x,y],axis)=>({
            x:x*camera[0]+camera[1]*cw+[-17,6,-38][axis],
            y:y*camera[0]+camera[2]*ch+(axis===0 ? 5:-7),w:32,h:16,
          }));
        }) : []),
        ...brushNodes.filter(inView).map(d=>({x:d.x-4,y:d.y-4,w:8,h:8})),
        ...(ctx.chartOptions.ternaryFocus ? [{ x: cw - (compact ? 78 : 112), y: top, w: compact ? 68 : 100, h: compact ? 67 : 90 }] : []),
        ...(canRead ? [{x:0,y:top,w:panelWidth+panelX,h:panelBottom-top}] : [])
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
      const reference = g.select(".ternary-national path");
      const updateMini=()=>{
        reference.attr("transform","scale("+(1/(g.node().transform.baseVal.consolidate()?.matrix.a || 1))+")");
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
      '<div class="legend-title">三方得票率' +
      (desktop && !canRead ? "　◆ 全臺基準" : "") +
      '</div><div class="legend-foot">' +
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
            .selectAll(".ternary-overview,.ternary-screen-callouts,.ternary-comparison,.ternary-histograms")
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
          g.select(".ternary-national path").attr("transform","scale("+(1/(baseK*t.k))+")");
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
          else svg.selectAll(".ternary-overview,.ternary-screen-callouts,.ternary-comparison,.ternary-histograms").attr("visibility", null);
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
