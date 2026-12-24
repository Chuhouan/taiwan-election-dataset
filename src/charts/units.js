import "../styles/v6-units.css";
import { color, polygonContains } from "d3";
import { compactUnitName, textFitsHex } from "./unit-labels.js";
import { markReadout } from "../data/mark-readout.js";
/** src/charts/units.js — explicit visualization service dependencies. */
export function install(ctx) {
  Object.assign(ctx, {
    hexPath,
    chartWinner,
    tileMetric,
    layoutHexUnits,
    drawHexRanking,
    drawPublicationHex,
    drawAlternative,
  });
  function hexPath(radius) {
    return (
      "M" +
      ctx.d3
        .range(6)
        .map((i) =>
          [
            Math.cos(((60 * i - 30) * Math.PI) / 180) * radius,
            Math.sin(((60 * i - 30) * Math.PI) / 180) * radius,
          ].join(","),
        )
        .join("L") +
      "Z"
    );
  }

  function chartWinner(r) {
    return ctx.state.metric === "runner"
      ? r.candidates[1] || { name: "無第二名", party: "無", share: null }
      : r.candidates[0];
  }

  ctx.markReadout = r => markReadout(ctx, r);
  function tileMetric(r) { return ctx.markReadout(r).formatted; }

  // Solve a shared cell radius across all county panels so each town carries equal weight.
  function groupedTowns(rows, width, top, bottom) {
    const groups = [...ctx.d3.group(rows, d=>d.county)]
      .sort(([a],[b])=>ctx.COUNTY_ORDER.indexOf(a)-ctx.COUNTY_ORDER.indexOf(b));
    const maxCount = Math.max(...groups.map(([,items])=>items.length));
    let best;
    for(let columns=3; columns<=Math.min(11,groups.length);columns++){
      const w=(width-56)/columns,h=(bottom-top)/Math.ceil(groups.length/columns);
      for(let across=3;across<=maxCount;across++){
        const down=Math.ceil(maxCount/across);
        const r=Math.min((w-18)/(Math.sqrt(3)*(across+.5)),(h-38)/(1.5*down+.5));
        const score=r*(.95+.05*groups.length/(columns*Math.ceil(groups.length/columns)));
        if (!best || score>best.score) best={w,h,across,columns,r,score};
      }
    }
    if(!best || best.r<5) return null;
    const {w,h,across,columns,r}=best, nodes=[], headings=[];
    groups.forEach(([code,items],i)=>{
      const x=28+(i%columns)*w, y=top+Math.floor(i/columns)*h;
      headings.push({x,y,name:ctx.data.counties[code],count:items.length,width:w-17});
      items.forEach((row,j)=>{
        const line=Math.floor(j/across);
        nodes.push({r:row,key:ctx.keyOf(row),radius:r-.8,
          x:x+r*(1+Math.sqrt(3)*(j%across+.5*(line%2))),y:y+28+r*(1+line*1.5)});
      });
    });
    return {nodes,headings};
  }

  // Allocate whole columns rather than scaling the less numerous parties up.
  function partyGrid(rows, width, top, bottom) {
    const groups = [...ctx.d3.group(rows, r => r.candidates[0].party)]
      .sort((a, b) => b[1].length - a[1].length);
    if (groups.length < 2 || groups.length > 5 || width < 760) return;
    const height = bottom - top - 46, gap = 30;
    const usable = width - 72 - gap * (groups.length - 1);
    let best;
    for (let down = 1; down <= groups[0][1].length; down++) {
      const panels = groups.map(([name, items]) => {
        const cols = Math.ceil(items.length/down);
        const scale = Math.sqrt(3) * (cols + (items.length > cols ? .5 : 0));
        const min = Math.max(118, name.length*15+58);
        return {name, items, cols, scale, min};
      });
      let r = Math.min(90, height/(.5+1.5*down));
      const fixed = new Set();
      for (;;) {
        const fluid = panels.filter(p=>!fixed.has(p));
        if (!fluid.length) break;
        const room = usable - [...fixed].reduce((sum,p)=>sum+p.min,0);
        r = Math.min(r, room/fluid.reduce((sum,p)=>sum+p.scale,0));
        const small = fluid.filter(p=>p.scale*r < p.min);
        if (!small.length) break;
        for (const p of small) fixed.add(p);
      }
      const total = panels.reduce((sum,p)=>sum+Math.max(p.scale*r,p.min),0);
      if (total <= usable+.01 && r > (best?.r || 5)) best = {r, panels,total};
      if (best && height/(2+1.5*down) <= best.r) break;
    }
    if (!best) return;
    const {r,panels,total}=best, nodes=[], headings=[];
    let left=36+(usable-total)/2;
    for (const {items,name,cols,scale,min} of panels) {
      const w = Math.max(min,scale*r);
      headings.push({name, x:left, y:top, width:w, count:items.length, tone:ctx.color(name)});
      const start=left+(w-r*scale)/2;
      items.forEach((row,i)=>{
        const line=Math.floor(i/cols);
        nodes.push({r:row,key:ctx.keyOf(row),radius:r-Math.min(2,r*.08),
          x:start+Math.sqrt(3)*r*(.5+i%cols+.5*(line%2)), y:top+40+r*(1+line*1.5)});
      });
      left+=w+gap;
    }
    return {nodes,headings,party:true};
  }

  // Put matched districts on one uniform lattice anchored to projected
  // town centroids. Assign crowded towns first and keep a cell unique.
  function geographicTowns(rows, width, top, bottom) {
    const features = ctx.lodFeatures[0];
    const items = rows.map(row => {
      const key = ctx.keyOf(row);
      return { r: row, key, feature: features?.get(key) };
    });
    if (!items.length || items.some(d => !d.feature)) return null;
    const islands = new Map([["09007", 0], ["09020", 1], ["10016", 2]]);
    const mainland = items.filter(d => !islands.has(d.r.county));
    const useInsets = !ctx.state.county && mainland.length > 10;
    const frame = useInsets ? mainland : items;
    const spacing = Math.sqrt(3);
    const lattice = (row, col) => ({
      key: col + "," + row,
      x: (col + .5 * (row & 1)) * spacing,
      y: row * 1.5,
    });
    const projection = ctx.d3.geoMercator().fitSize(
      [45, 53], { type: "FeatureCollection", features: frame.map(d => d.feature) },
    );
    const path = ctx.d3.geoPath(projection);
    let mainlandCells = null;
    if (useInsets && frame.length >= 290) {
      const counties = ctx.topology.objects.counties.geometries
        .filter(f => !islands.has(f.properties.COUNTYCODE));
      const merged = ctx.topojson.merge(ctx.topology, counties);
      const island = ctx.d3.greatest(merged.coordinates.map(coordinates => ({ type: "Polygon", coordinates })), ctx.d3.geoArea);
      if (island) {
        // Fit the lattice to Taiwan's main coastline. Grow only until every
        // mainland district can occupy a distinct inland cell.
        for (let extent = 34; extent <= 92; extent++) {
          projection.fitSize([extent, extent], island);
          const outline = island.coordinates[0].map(projection);
          const cells = [];
          const [lo, hi] = ctx.d3.extent(outline, d => d[0]);
          for (let j = 0; j <= Math.ceil(extent / 1.5); j++) {
            for (let i = Math.floor(lo / spacing); i <= Math.ceil(hi / spacing); i++) {
              const cell = lattice(j, i);
              if (polygonContains(outline, [cell.x, cell.y])) cells.push(cell);
            }
          }
          if (cells.length >= frame.length) {
            // Trim only peripheral cells when the projected outline has
            // more slots than towns, so unused capacity cannot open inland gaps.
            const anchors = frame.map(d => path.centroid(d.feature));
            const occupied = new Set(cells.map(cell => cell.key));
            const nearby = cell => anchors.reduce((min, [x, y]) =>
              Math.min(min, (cell.x - x) ** 2 + (cell.y - y) ** 2), Infinity);
            for (const cell of cells) {
              const row = Math.round(cell.y / 1.5);
              const col = Math.round(cell.x / spacing - .5 * (row & 1));
              const adj = col + ((row & 1) ? 1 : -1);
              const neighbours = [[row, col + 1], [row, col - 1],
                [row + 1, col], [row + 1, adj], [row - 1, col], [row - 1, adj]];
              cell.edge = neighbours.reduce((sum, [j, i]) => sum + !occupied.has(i + "," + j), 0);
              cell.distance = nearby(cell);
            }
            mainlandCells = cells
              .sort((a, b) => a.edge - b.edge || a.distance - b.distance)
              .slice(0, frame.length);
            break;
          }
        }
      }
    }
    const west = mainlandCells ? ctx.d3.min(mainlandCells, cell => cell.x) : 0;
    const height = mainlandCells ? ctx.d3.max(mainlandCells, cell => cell.y) : 53;
    const cost = (d, cell) => (d.ax - cell.x) ** 2 + (d.ay - cell.y) ** 2;
    for (const d of items) {
      const inset = useInsets ? islands.get(d.r.county) : undefined;
      if (inset === undefined) {
        [d.ax, d.ay] = path.centroid(d.feature);
      } else {
        d.ax = west - 13;
        d.ay = height * (.19 + inset * .26);
      }
      if (inset === undefined && mainlandCells) d.cells = mainlandCells.slice();
      else {
        const row = Math.round(d.ay / 1.5);
        const col = Math.round(d.ax / spacing);
        d.cells = [];
        const room = inset === undefined ? 10 : 3;
        for (let j = row - room; j <= row + room; j++) {
          for (let i = col - room; i <= col + room; i++) d.cells.push(lattice(j, i));
        }
      }
      d.cells.sort((a, b) => cost(d, a) - cost(d, b));
      d.density = items.filter(other => cost(d, { x: other.ax, y: other.ay }) < 36).length;
    }
    const occupied = new Set();
    for (const d of items.sort((a, b) => b.density - a.density || a.key.localeCompare(b.key))) {
      d.cell = d.cells.find(cell => !occupied.has(cell.key));
      if (!d.cell) return null;
      occupied.add(d.cell.key);
    }
    for (let pass = 0; pass < 3; pass++) {
      for (const d of items) {
        occupied.delete(d.cell.key);
        d.cell = d.cells.find(cell => !occupied.has(cell.key));
        occupied.add(d.cell.key);
      }
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        for (let j = 0; j < i; j++) {
          const b = items[j];
          if (useInsets && (islands.get(a.r.county) !== islands.get(b.r.county))) continue;
          if (cost(a, b.cell) + cost(b, a.cell) < cost(a, a.cell) + cost(b, b.cell))
            [a.cell, b.cell] = [b.cell, a.cell];
        }
      }
    }
    const [left, right] = ctx.d3.extent(items, d => d.cell.x);
    const [north, south] = ctx.d3.extent(items, d => d.cell.y);
    const scale = Math.min((width - 54) / (right - left + 2), (bottom - top) / (south - north + 2), 75);
    return {
      geographic: true,
      nodes: items.map(d => ({
        r: d.r, key: d.key, radius: scale * .93,
        x: width / 2 + (d.cell.x - (left + right) / 2) * scale,
        y: (top + bottom) / 2 + (d.cell.y - (north + south) / 2) * scale,
      })),
    };
  }

  function layoutHexUnits(input, cw, ch, top, bottom) {
    let rs = input.slice();
    const countyLayout =
        ctx.chartOptions.hexLayout === "geo" &&
        !ctx.isLeg() &&
        !ctx.state.county &&
        rs.every((r) => r.town === "000" && ctx.COUNTY_TILES[r.county]),
      summary = countyLayout && cw >= 900,
      plotWidth = summary ? cw * 0.57 : cw;
    if (ctx.chartOptions.hexLayout === "geo" && !countyLayout && !ctx.isLeg()) {
      const geographic = geographicTowns(rs, cw, top, bottom);
      if (geographic) return geographic;
    }
    if (ctx.chartOptions.hexLayout === "group" && !ctx.state.county && rs.length > 30) {
      const grouped = groupedTowns(rs, cw, top, bottom);
      if (grouped) return grouped;
    }
    if (["geo", "group"].includes(ctx.chartOptions.hexLayout) && !countyLayout)
      rs.sort((a,b)=>ctx.COUNTY_ORDER.indexOf(a.county)-ctx.COUNTY_ORDER.indexOf(b.county));
    if (!["geo", "group"].includes(ctx.chartOptions.hexLayout))
      rs.sort((a, b) =>
        ctx.chartOptions.hexLayout === "party"
          ? ctx.d3.ascending(a.candidates[0].party, b.candidates[0].party) ||
            ctx.marginOf(b) - ctx.marginOf(a)
          : ctx.chartOptions.hexLayout === "margin"
            ? ctx.marginOf(a) - ctx.marginOf(b)
            : b.total - a.total,
      );
    if (ctx.chartOptions.hexLayout === "party" && ctx.atlasDesktop?.matches) {
      const grouped = partyGrid(rs,cw,top,bottom);
      if (grouped) return grouped;
    }
    const columns = Math.max(
        3,
        Math.ceil(
          Math.sqrt(
            ((rs.length * (plotWidth - 70)) / Math.max(80, bottom - top)) *
              0.866,
          ),
        ),
      ),
      positions = rs.map((r, i) => {
        const grid = countyLayout
          ? ctx.COUNTY_TILES[r.county]
          : [i % columns, Math.floor(i / columns)];
        return {
          r,
          key: ctx.keyOf(r),
          ux: (grid[0] + 0.5 * (grid[1] & 1)) * Math.sqrt(3),
          uy: grid[1] * 1.5,
        };
      }),
      minx = ctx.d3.min(positions, (d) => d.ux) - 1,
      maxx = ctx.d3.max(positions, (d) => d.ux) + 1,
      miny = ctx.d3.min(positions, (d) => d.uy) - 1,
      maxy = ctx.d3.max(positions, (d) => d.uy) + 1,
      rr = Math.max(
        9,
        Math.min(
          (plotWidth - 70) / (maxx - minx),
          (bottom - top) / (maxy - miny),
          countyLayout ? 120 : 90,
        ),
      );
    return {
      summary,
      geographicCounty: countyLayout,
      nodes: positions.map((d) => ({
        ...d,
        x: plotWidth / 2 + (d.ux - (minx + maxx) / 2) * rr,
        y: (top + bottom) / 2 + (d.uy - (miny + maxy) / 2) * rr,
        radius: rr - 2,
      })),
    };
  }

  function drawCountyNames(svg, layout) {
    const caption=svg.selectAll(".hex-county-title").data(layout.headings || []).join("g")
      .attr("class","hex-county-title").attr("pointer-events","none")
      .attr("transform",d=>"translate("+d.x+","+d.y+")");
    caption.selectAll("*").remove();
    caption.append("line").attr("x2",d=>d.width).attr("stroke",d=>d.tone||"var(--line)")
      .attr("stroke-width",layout.party?3:1);
    caption.append("text").attr("y",18).attr("font-size",13).attr("font-weight",650).attr("fill","var(--ink)").text(d=>d.name);
    caption.append("text").attr("y",18).attr("x",d=>d.width).attr("text-anchor","end")
      .attr("font-size",12).attr("fill","var(--muted)").text(d=>d.count);
    if(layout.party)caption.selectAll("text").attr("y",25).attr("font-size",16).attr("font-weight",650);
  }
  function drawHexRanking(svg, rs, cw, top, bottom, publication = false) {
    if (!rs.length || bottom-top<115) {svg.selectAll(".hex-ranking").remove();return}
    const group=svg.selectAll(".hex-ranking").data([null]).join("g").attr("class","hex-ranking");
    const left=cw*.588,right=cw-38,metric=ctx.state.metric;
    const low=["winner","runner","margin","competitive"].includes(metric);
    const value=r=>low?(r.candidates.length>1?ctx.marginOf(r):null):ctx.markReadout(r).value;
    const sorted=rs.map(r=>({r,key:ctx.keyOf(r),v:value(r)})).filter(d=>Number.isFinite(d.v))
      .sort((a,b)=>low?a.v-b.v:b.v-a.v);
    const unit=low?"個百分點":ctx.markReadout(rs[0]).unit;
    const title=low?"前兩名差距":metric==="bivariate"||metric==="share"?ctx.state.candidate+"得票率":
      metric==="swing"?ctx.state.swingParty+"得票率變化":ctx.metricDefinition().title;
    const usable=bottom-top-85;
    const rank=sorted.slice(0,Math.max(1,Math.floor(usable/32)));
    const step=Math.min(38,usable/Math.max(1,rank.length));
    const px=ctx.d3.scaleLinear().domain([Math.min(0,ctx.d3.min(rank,d=>d.v)??0),Math.max(0,ctx.d3.max(rank,d=>d.v)??0)])
      .range([left+112,right-(unit==="票"?91:64)]);
    if (px.domain()[0]===px.domain()[1])px.domain([0,1]);
    const ink=publication?"#203238":"var(--ink)",sub=publication?"#526670":"var(--muted)",line=publication?"#d8dddd":"var(--line)";
    group.selectAll(":scope > text,:scope > line").remove();
    function print(x,y,content,size,color=ink,anchor="start"){
      return group.append("text").attr("x",x).attr("y",y).attr("font-size",size)
        .attr("fill",color).attr("text-anchor",anchor).text(content);
    }
    print(left,top+13,title,21).style("font-family","var(--headline-font)").attr("font-weight",700);
    print(right,top+11,(low?"由小至大":"由大至小")+(unit?" · "+unit:""),13,sub,"end");
    group.append("line").attr("x1",left).attr("x2",right).attr("y1",top+28).attr("y2",top+28).attr("stroke",line);
    const y=i=>top+31+step*(i+.5);
    const rows=group.selectAll(".hex-ranking-row").data(rank,d=>d.key)
      .join(enter=>enter.append("g").attr("transform",(_,i)=>`translate(0,${y(i)})`))
      .attr("class","hex-ranking-row").order();
    rows.interrupt("rank").transition("rank").duration(ctx.motionCross?0:ctx.duration())
      .attr("transform",(_,i)=>`translate(0,${y(i)})`);
    const element=(tag,name)=>rows.selectAll("."+name).data(d=>[d]).join(tag).attr("class",name);
    element("rect","hex-rank-hit").attr("x",left-7).attr("y",-step/2).attr("width",right-left+14).attr("height",step).attr("fill","transparent");
    element("text","hex-rank-order").attr("x",left).attr("y",4).attr("font-size",12).attr("fill",sub).text(d=>String(rank.indexOf(d)+1).padStart(2,"0"));
    element("text","hex-rank-name").attr("x",left+33).attr("y",5).attr("font-size",14).attr("font-weight",600).attr("fill",ink).text(d=>ctx.areaName(d.r));
    element("line","hex-rank-track").attr("x1",px.range()[0]).attr("x2",px.range()[1]).attr("stroke",line);
    element("rect","hex-rank-bar").attr("stroke",sub).attr("stroke-opacity",.25).attr("x",d=>Math.min(px(0),px(d.v))).attr("y",-2).attr("height",4)
      .attr("data-value",d=>d.v).attr("width",d=>Math.abs(px(d.v)-px(0))).attr("fill",d=>ctx.fill(d.r,d.key));
    element("circle","hex-rank-dot").attr("stroke",sub).attr("stroke-opacity",.55).attr("cx",d=>px(d.v)).attr("r",5.2).attr("fill",d=>ctx.fill(d.r,d.key));
    element("text","hex-rank-value").attr("x",right).attr("y",5).attr("text-anchor","end").attr("font-size",15).attr("fill",ink)
      .text(d=>unit==="票"?ctx.fmt(d.v):d.v.toFixed(2));
    if (!publication) ctx.wireChart(rows);
    else rows.attr("data-region-key", d=>d.key);
    if(low)rows.attr("aria-label",d=>ctx.areaName(d.r)+" · 前兩名差距 "+d.v.toFixed(2)+" 個百分點");
    print(left,bottom-9,"顯示 "+rank.length+"／"+rs.length+" 縣市"+(sorted.length<rs.length?" · 缺值 "+(rs.length-sorted.length):""),13,sub);
    if(!publication&&ctx.setAtlasView)print(right,bottom-9,"查看完整地區對照　↗",14,"var(--accent)","end")
      .attr("role","button").attr("tabindex",0).style("cursor","pointer")
      .on("click",()=>ctx.setAtlasView("compare")).on("keydown",ev=>{
        if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();ctx.setAtlasView("compare")}
      });
  }

  function drawPublicationHex(svg, width, height) {
    const rs = ctx.overviewRecords(),
      layout = ctx.layoutHexUnits(rs, width, height, 24, height - 30),
      units = svg
        .append("g")
        .selectAll("g")
        .data(layout.nodes)
        .join("g")
        .attr("class", "unit")
        .attr("data-region-key", (d) => d.key)
        .classed("light-fill", !["winner", "runner"].includes(ctx.state.metric))
        .attr("transform", (d) => `translate(${d.x},${d.y})`);
    units
      .append("path")
      .attr("class", "unit-shape")
      .attr("d", (d) => ctx.hexPath(d.radius))
      .attr("fill", (d) => ctx.fill(d.r, d.key))
      .attr("stroke", "#fff")
      .attr("stroke-width", 2);
    units
      .append("text")
      .attr("class", "unit-name")
      .attr("y", ctx.chartOptions.hexLabels === "simple" ? 5 : -8)
      .attr("text-anchor", "middle")
      .style(
        "font-size",
        (d) => Math.max(12, Math.min(22, d.radius * 0.25)) + "px",
      )
      .style("opacity", (d) => (ctx.state.labels && d.radius >= 16 ? 1 : 0))
      .text((d) =>
        ctx.isLeg()
          ? (ctx.data.counties[d.r.county] || "").slice(0, 2) +
            " " +
            Number(d.r.district)
          : ctx.areaName(d.r),
      );
    if (ctx.chartOptions.hexLabels !== "simple")
      units
        .append("text")
        .attr("class", "unit-value")
        .attr("y", 14)
        .attr("text-anchor", "middle")
        .style(
          "font-size",
          (d) => Math.max(12, Math.min(24, d.radius * 0.28)) + "px",
        )
        .style("opacity", (d) => (d.radius >= 20 ? 1 : 0))
        .text((d) => ctx.tileMetric(d.r));
    if (ctx.chartOptions.hexLabels === "detail")
      units
        .append("text")
        .attr("class", "unit-candidate")
        .attr("y", 33)
        .attr("text-anchor", "middle")
        .style("font-size", "12px")
        .style("opacity", (d) => (d.radius > 40 ? 1 : 0))
        .text((d) => ctx.markReadout(d.r).candidate);
    if(layout.headings){
      if(!layout.party) units.selectAll("text").remove();
      drawCountyNames(svg,layout);
    }
    if (layout.summary)
      ctx.drawHexRanking(svg, rs, width, 24, height - 30, true);
  }

  function drawAlternative() {
    if (ctx.state.chart === "small") {
      ctx.isLeg() ? ctx.drawSeatArc() : ctx.drawSmallMultiples();
      return;
    }
    if (ctx.state.chart === "ternary") {
      ctx.drawTernary();
      return;
    }
    if (ctx.state.chart === "scatter" && ctx.state.distribution === "swarm") {
      ctx.drawBeeswarm();
      return;
    }
    const host = ctx.chartDimensions(),
      cw = Math.max(300, host.width),
      ch = Math.max(260, host.height),
      svg = ctx.d3.select("#scatter").attr("viewBox", `0 0 ${cw} ${ch}`);
    let rs = ctx.overviewRecords();
    if (
      ctx.altMode !== ctx.state.chart ||
      !svg.select(".alternative-stage").size()
    ) {
      svg.node().replaceChildren();
      svg.append("g").attr("class", "alternative-stage");
      ctx.altPositions = new Map();
      ctx.altMode = ctx.state.chart;
    }
    const stage = svg.select(".alternative-stage");
    let nodes = [];
    const top = ctx.chartToolsBottom() + (ctx.atlasDesktop?.matches && !ctx.dualMode && ctx.chartOptions.hexLayout==="geo" ? 9 : 30),
      bot = ch - (ctx.dualMode ? 95 : 12),
      layout = ctx.layoutHexUnits(rs, cw, ch, top, bot);
    nodes = layout.nodes;
    drawCountyNames(svg,layout);
    const geographic = layout.geographic || layout.geographicCounty;
    const geographicLayout = ctx.chartOptions.hexLayout === "geo" && geographic;
    svg.selectAll(".tile-counts").remove();
    if (geographicLayout && layout.geographic && !ctx.dualMode &&
        document.body.matches(".detail-closed[data-hex-rail=true]:not(.conditions-open)") && cw >= 940 && ctx.atlasDesktop?.matches &&
        !ctx.state.county && ctx.state.metric === "winner") {
      const counts=ctx.d3.rollups(rs.filter(r=>r.total && r.candidates[0]),group=>group.length,r=>r.candidates[0].party)
        .sort((a,b)=>b[1]-a[1]);
      const ledger=svg.append("g").attr("class","tile-counts").attr("pointer-events","none")
        .attr("transform","translate("+(cw-Math.min(310,cw*.25))+","+Math.max(48,ch*.24)+")");
      const span=cw*.19;
      ledger.append("text").attr("font-size",14).text("各地第一名政黨");
      counts.slice(0,Math.max(1,Math.floor((ch*.7-15)/54))).forEach(([party,n],i)=>{
        const line=ledger.append("g").attr("transform","translate(0,"+(i*54+40)+")")
          .attr("pointer-events","all")
          .on("pointerenter",()=>stage.selectAll(".unit").classed("tile-muted",d=>d.r.candidates[0]?.party!==party))
          .on("pointerleave",()=>stage.selectAll(".unit").classed("tile-muted",false));
        line.append("rect").attr("width",span).attr("y",-25).attr("height",51).attr("fill","transparent");
        line.append("text").attr("font-size",15).text(party);
        line.append("text").attr("text-anchor","end").attr("x",span).attr("font-size",24).text(n);
        line.append("rect").attr("y",10).attr("height",4).attr("width",span).attr("fill","var(--rule)");
        line.append("rect").attr("y",10).attr("height",4).attr("width",span*n/rs.length).attr("fill",ctx.color(party));
      });
    }
    svg.attr("data-hex-geography", geographicLayout ? "relative" : null);
    const geo = ctx.$("#hex-layout option[value=geo]");
    if (geo) geo.textContent = ctx.isLeg() ? "依縣市排列" : "相對地理位置";
    if (layout.summary) ctx.drawHexRanking(svg, rs, cw, top, bot);
    else svg.selectAll(".hex-ranking").remove();
    const joining = stage.selectAll(".unit").classed("tile-muted",false).data(nodes, (d) => d.key);
    joining
      .exit()
      .transition()
      .duration(ctx.duration() / 2)
      .style("opacity", 0)
      .remove();
    const entering = joining
      .enter()
      .append("g")
      .attr("class", "unit")
      .attr("transform", (d) => {
        if (ctx.motionCross) return `translate(${d.x},${d.y})`;
        const prev = ctx.altPositions.get(d.key),
          geo = ctx.geoByKey[ctx.isLeg() ? d.r.county + "/000" : d.key],
          p = prev || (geo ? geo.path.centroid(geo.f) : [cw / 2, ch / 2]);
        return `translate(${p[0]},${p[1]}) scale(.3)`;
      })
      .style("opacity", 0);
    entering
      .append(ctx.state.chart === "hex" ? "path" : "circle")
      .attr("class", "unit-shape")
      .attr("fill", (d) => ctx.fill(d.r, d.key));
    // Dense grouped grids use county headers. Do not lay out hundreds of
    // invisible glyph runs. A change of layout may reuse the same units.
    const dense = !!layout.headings && nodes.length>55;
    const allUnits = entering.merge(joining);
    if (dense) allUnits.selectAll("text").remove();
    else for(const name of ["unit-name","unit-value","unit-candidate"])
      allUnits.filter(function(){return !this.querySelector("."+name)})
        .append("text").attr("class",name).attr("text-anchor","middle");
    const generation = (Number(svg.attr("data-generation")) || 0) + 1;
    svg.attr("data-generation", generation);
    const all = entering.merge(joining);
    svg.attr("data-render-ready", all.empty() ? "true" : "false");
    ctx.wireChart(all);
    all
      .classed("selected", (d) => d.key === ctx.state.key)
      .attr("data-region-key", (d) => d.key);
    const shapes=all.select(".unit-shape");
    (ctx.motionCross ? shapes.interrupt() : shapes.transition().duration(ctx.duration()))
      .attr("d", (d) =>
        ctx.state.chart === "hex" ? ctx.hexPath(d.radius) : null,
      )
      .attr("r", (d) => (ctx.state.chart === "bubble" ? d.radius : null))
      .attr("fill", (d) => ctx.fill(d.r, d.key))
      .attr("stroke", (d) => {
        if (d.key === ctx.state.key) return "#142b48";
        return ctx.state.chart === "bubble" ? "none" : "#fff";
      })
      .attr("stroke-width", (d) => (d.key === ctx.state.key ? 3 : 2));
    if(!dense) all
      .select(".unit-name")
      .attr("y", (d) => (d.radius > 25 ? -11 : -4))
      .style("font-size", (d) => (d.radius > 28 ? "11px" : "9px"))
      .text((d) => {
        if (ctx.isLeg())
          return (
            (ctx.data.counties[d.r.county] || "")
              .replace("臺", "台")
              .slice(0, 2) +
            " " +
            Number(d.r.district)
          );
        return ctx.areaName(d.r);
      })
      .style("opacity", (d) => (ctx.state.labels && d.radius >= 16 ? 1 : 0));
    all
      .select(".unit-value")
      .attr("y", (d) => (d.radius > 25 ? 7 : 8))
      .style("font-size", (d) =>
        ctx.isLeg() && ctx.state.chart === "hex"
          ? "12px"
          : d.radius > 30
            ? "17px"
            : "11px",
      )
      .text((d) =>
        ctx.state.chart === "bubble"
          ? d.r.total >= 10000
            ? (d.r.total / 10000).toFixed(1) + "萬"
            : ctx.fmt(d.r.total)
          : ctx.tileMetric(d.r),
      )
      .style("opacity", (d) => (d.radius >= 20 ? 1 : 0));
    if (ctx.state.chart === "hex") {
      all.on("dblclick", (_, d) => {
        if (!ctx.isLeg() && d.r.town === "000") ctx.selectRegion(d.key, true);
      });
      all
        .select(".unit-name")
        .attr(
          "y",
          ctx.chartOptions.hexLabels === "simple"
              ? 4
              : -8,
        )
        .style(
          "font-size",
          (d) => Math.min(18, Math.max(12, d.radius * 0.22)) + "px",
        );
      all
        .select(".unit-value")
        .attr("y", 15)
        .text((d) =>
          ctx.chartOptions.hexLabels === "simple" ? "" : ctx.tileMetric(d.r),
        )
        .style(
          "font-size",
          ctx.chartOptions.hexLabels === "simple" ? "16px" : null,
        )
        .style("opacity", (d) =>
          d.radius >= 20 &&
          ctx.chartOptions.hexLabels !== "simple"
            ? 1
            : 0,
        );
    }
    all
      .select(".unit-candidate")
      .attr("y", (d) => (d.radius > 30 ? 24 : 21))
      .style("font-size", "9px")
      .text((d) => ctx.markReadout(d.r).candidate)
      .style("opacity", (d) =>
        ctx.state.labels &&
        ctx.state.chart !== "bubble" &&
        d.radius > 30 &&
        (ctx.state.chart !== "hex" || ctx.chartOptions.hexLabels === "detail")
          ? 1
          : 0,
      );
    if (!dense && ctx.state.chart === "hex" && (nodes.length>55 || ctx.dualMode && cw < 760)) {
      all.select(".unit-value").style("opacity",0);
      all.select(".unit-candidate").style("opacity",0);
      all.select(".unit-name").text(d => {
        const name=compactUnitName(d.r,ctx.areaName(d.r));
        return ctx.isLeg() && d.r.district ? name+" "+Number(d.r.district) : name;
      })
        .attr("y",4).style("font-size","12px")
        .style("opacity",ctx.state.labels ? 1 : 0);
      const labels=all.select(".unit-name").nodes();
      const hidden=labels.filter(label=>layout.headings || !textFitsHex(label.getBBox(),label.__data__.radius));
      for(const label of hidden)label.style.opacity="0";
    }
    if(ctx.state.chart==="hex"){
      let active;
      const shade = party=>{
        if(active===party)return;
        active=party;
        all.classed("other-winner",d=>!!party && d.r.candidates[0].party!==party);
      };
      all.classed("other-winner",false)
        .on("pointerenter.party",layout.party?(_,d)=>shade(d.r.candidates[0].party):null)
        .on("pointerleave.party",layout.party?ev=>shade(ev.relatedTarget?.closest?.(".unit")?.__data__?.r?.candidates[0].party):null);
      if(!dense) all.style("--unit-county",d=>Math.max(11,Math.min(21,d.radius*.355))+"px")
        .style("--unit-metric",d=>Math.max(10,Math.min(19,d.radius*.31))+"px")
        .style("--unit-person",d=>Math.max(10,Math.min(14,d.radius*.24))+"px");
      if(!dense) all.each(function(d) {
        const base=color(ctx.fill(d.r,d.key))?.rgb();
        if (!base) return;
        const luminance=[base.r,base.g,base.b].reduce((s,c,i)=>s+[.2126,.7152,.0722][i]*Math.pow((c/255+.055)/1.055,2.4),0);
        this.style.setProperty("--unit-ink",luminance>.19?"#071724":"#fffefa");
      });
      if(!ctx.isLeg()&&nodes.length<=55&&!(ctx.dualMode&&cw<760)){
        const name=all.select(".unit-name"),metric=all.select(".unit-value"),person=all.select(".unit-candidate");
        name.attr("y",d=>ctx.chartOptions.hexLabels==="simple"||d.radius<31?Math.min(6,d.radius*.13):ctx.chartOptions.hexLabels==="detail"&&d.radius>=43?-13:-5);
        name.text(d=>d.radius<31?compactUnitName(d.r,ctx.areaName(d.r)):ctx.areaName(d.r));
        metric.style("opacity",d=>d.radius<31||ctx.chartOptions.hexLabels==="simple"?0:1).attr("y",d=>ctx.chartOptions.hexLabels==="detail"&&d.radius>=43?5:14);
        person.attr("y",d=>Math.min(23,d.radius*.49));
        const omitted=all.selectAll("text").nodes().filter(el=>!textFitsHex(el.getBBox(),el.__data__.radius,1));
        for (const text of omitted) text.style.opacity="0";
      }
    }
    all.each(function (d) {
      if (ctx.state.chart !== "bubble") return;
      for (const cls of [".unit-name", ".unit-value"]) {
        const label = this.querySelector(cls);
        if (label && label.getComputedTextLength() > d.radius * 1.7)
          label.style.opacity = "0";
      }
    });
    svg.selectAll(".hex-selection-callout").remove();
    const selected = nodes.find((d) => d.key === ctx.state.key);
    if (selected && !ctx.dualMode)
      svg.append("text")
        .attr("class", "hex-selection-callout")
        .attr("x", 28)
        .attr("y", top - 10)
        .attr("fill", "var(--ink)")
        .attr("font-size", 13)
        .text("固定檢視 · " + ctx.areaName(selected.r, true) + " · " + ctx.tileMetric(selected.r));
    all.classed(
      "light-fill",
      (d) => !["winner", "runner"].includes(ctx.state.metric),
    );
    const positioned=ctx.motionCross ? all.interrupt() : all.interrupt().transition()
      .duration(ctx.duration()).delay((d,i)=>Math.min(i*3,80)).ease(ctx.d3.easeCubicInOut);
    positioned.attr("transform",d=>`translate(${d.x},${d.y}) scale(1)`).style("opacity",1);
    if(ctx.motionCross)svg.attr("data-render-ready","true");
    else positioned.on("end.ready",function(d,i){
      if(i===nodes.length-1 && Number(svg.attr("data-generation"))===generation)svg.attr("data-render-ready","true");
    });
    ctx.altPositions = new Map(nodes.map((d) => [d.key, [d.x, d.y]]));
  }
}
