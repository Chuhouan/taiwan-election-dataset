import { motionDuration } from "../core/motion.js";
import "../styles/bubbles.css";
import {partyIcon} from "../ui/party-emblems.js";
import { candidateMark } from "../ui/elected-mark.js";
import { drawPublicationBubbles } from "./publication-bubbles.js";
import { packVoteGroups } from "./bubble-layout.js";
import { rankVoteRegions } from "../data/vote-scale.js";
import { countyBubbles, drawCountyFrame } from "./county-bubbles.js";
import { packIsland } from "./island-bubbles.js";

const islandCounties = ["09007", "09020", "10016"];

export function installBubbles(ctx) {
  ctx.drawPublicationBubbles = drawPublicationBubbles;
  let jumpSignature = "", query = "",
    lastInspected = "",
    scopeSignature = "",
    layoutSignature = "",
    cached = [],
    ranking = null;
  const pane = ctx.$("#chart-pane");
  pane.insertAdjacentHTML(
    "beforeend",
    `<section id="bubble-rank" class="bubble-rank" hidden aria-label="完整地區票數排行">
    <header><strong>有效票排行</strong><span id="bubble-rank-count"></span></header>
    <label class="bubble-search"><span>⌕</span><input id="bubble-search" type="search" placeholder="查找地區" aria-label="在票數排行中查找地區"><button type="button" id="bubble-search-clear" aria-label="清除排行搜尋" hidden>×</button></label>
    <p id="bubble-query-state">按票數由多至少 · 搜尋只影響列表</p>
    <div id="bubble-rank-list" role="group" aria-label="地區有效票與累積占比"></div>
    <footer>占比與累積均以目前分析範圍有效票為分母。</footer></section>`,
  );
  pane.insertAdjacentHTML(
    "beforeend",
    '<div id="bubble-compact-tabs" class="bubble-compact-tabs" role="group" aria-label="緊湊工作區" hidden><button type="button" data-bubble-panel="chart">規模圖</button><button type="button" data-bubble-panel="rank">完整排行</button></div>',
  );
  const reading=document.createElement("aside");
  reading.className="bubble-reading";
  reading.hidden=true;
  const rankJump=document.createElement("select");
  rankJump.className="bubble-jump";
  rankJump.setAttribute("aria-label","按有效票排名定位地區");
  rankJump.onchange = () => {
    const key = rankJump.value;
    if (!key) return;
    ctx.selectRegion(key, false);
    if (!document.body.classList.contains("town-bubble-atlas")) return;
    const disk = ctx.$('.bubble-unit[data-region-key="' + CSS.escape(key) + '"] .unit-shape');
    if (!disk) return;
    const bounds = disk.getBoundingClientRect();
    if (bounds.top < 130 || bounds.bottom > innerHeight - 64)
      window.scrollBy({ top: bounds.top - innerHeight * .52, behavior: "instant" });
  };
  pane.append(reading);
  const countyLabel = document.createElement("label");
  countyLabel.id = "bubble-county-label";
  countyLabel.hidden = true;
  const countySelect = document.createElement("select");
  countySelect.setAttribute("aria-label", "縣市範圍");
  countyLabel.append(countySelect);
  ctx.$("#bubble-layout-label").after(countyLabel);
  countySelect.onchange = () => {
    const county = countySelect.value;
    if (county) {
      ctx.useCountyScope(county);
      if (ctx.state.county === county && ctx.state.key === county + "/000")
        ctx.clearInspection();
    } else if (ctx.state.county) ctx.$("#restore-area")?.click();
    countySelect.value = ctx.state.county;
  };
  const tabs = ctx.$("#bubble-compact-tabs");
  for (const button of tabs.querySelectorAll("button"))
    button.onclick = () => {
      ctx.chartOptions.bubbleCompactView = button.dataset.bubblePanel;
      ctx.updateUI();
    };
  const panel = ctx.$("#bubble-rank"),
    legend = ctx.$("#legend"),
    legendHome = document.createComment("bubble-legend-home");
  legend.before(legendHome);
  ctx.$("#bubble-search").oninput = (event) => {
    query = event.target.value;
    renderRows();
  };
  ctx.$("#bubble-search-clear").onclick = () => {
    query = "";
    ctx.$("#bubble-search").value = "";
    renderRows();
    ctx.$("#bubble-search").focus();
  };
  ctx.presentBubbleWorkspace = () => {
    if (ctx.state.chart === "bubble" && ctx.scoped().length) {
      if (legend.parentElement !== pane) pane.append(legend);
    } else if (legend.previousSibling !== legendHome) legendHome.after(legend);
    const compact = ctx.state.chart === "bubble" && ctx.chartDimensions().width < 900;
    const rankOnly = compact && ctx.chartOptions.bubbleCompactView === "rank";
    tabs.hidden =
      !compact ||
      !ctx.scoped().length ||
      (ctx.dualMode && ctx.dualFocus === "map");
    pane.classList.toggle("bubble-list-only", rankOnly);
    for (const button of tabs.querySelectorAll("button"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.bubblePanel === (rankOnly ? "rank" : "chart")),
      );
    panel.hidden =
      ctx.chartOptions.bubbleCompactView !== "rank" ||
      ctx.state.chart !== "bubble" ||
      !ctx.scoped().length ||
      (ctx.dualMode && ctx.dualFocus === "map");
    countyLabel.hidden = ctx.state.chart !== "bubble" || ctx.isLeg() ||
      (ctx.state.level !== "town" && !ctx.state.county) || ctx.chartOptions.bubbleLayout !== "county" ||
      ctx.chartOptions.bubbleParty;
    if (!countyLabel.hidden) {
      const counties = Object.entries(ctx.data.counties)
        .filter(([code]) => ctx.valid(ctx.records[code + "/000"]));
      const signature = counties.map(([code]) => code).join();
      if (countySelect.dataset.options !== signature) {
        countySelect.dataset.options = signature;
        countySelect.replaceChildren(new Option("全臺縣市", ""),
          ...counties.map(([code, name]) => new Option(name, code)));
      }
      countySelect.value = ctx.state.county;
    }
    syncPinnedRow();
  };
  function syncPinnedRow() {
    if (panel.hidden || lastInspected === ctx.state.key) return;
    if (!ctx.state.key) {
      lastInspected = "";
      return;
    }
    const row = [...panel.querySelectorAll(".bubble-rank-row")].find(
      (n) => n.dataset.regionKey === ctx.state.key,
    );
    if (row) {
      row.scrollIntoView({ block: "nearest", inline: "nearest" });
      lastInspected = ctx.state.key;
    }
  }
  const shareText = (value) =>
    value > 0 && value < 0.01 ? "<0.01" : value.toFixed(2);
  ctx.drawBubbleWorkspace = draw;
  function renderRows() {
    if (!ranking) return;
    const needle = query.trim().replaceAll("台", "臺"),
      visible = ranking.rows.filter((d) =>
        ctx.areaName(d.r, true).replaceAll("台", "臺").includes(needle),
      );
    ctx.$("#bubble-search-clear").hidden = !query;
    ctx.$("#bubble-rank-count").textContent = ranking.rows.length + " 地區";
    ctx.$("#bubble-query-state").textContent = query
      ? `找到 ${visible.length}／${ranking.rows.length} 地區 · 圖表範圍不變`
      : "按票數由多至少 · 搜尋只影響列表";
    const rowBefore = ctx.captureRankRows?.(ctx.$$(".bubble-rank-row")) || new Map();
    const list = ctx.d3.select("#bubble-rank-list"),
      rows = list
        .selectAll("button")
        .data(visible, (d) => ctx.keyOf(d.r))
        .join((enter) => {
          const row = enter
            .append("button")
            .attr("type", "button")
            .attr("class", "bubble-rank-row");
          row.append("span").attr("class", "bubble-row-number");
          const content = row
            .append("span")
            .attr("class", "bubble-row-content");
          content.append("span").attr("class", "bubble-row-name");
          content.append("span").attr("class", "bubble-row-track").append("i");
          const values = row.append("span").attr("class", "bubble-row-values");
          values.append("b");
          values.append("small");
          return row;
        }, update=>update, exit=>{ctx.fadeRankExit?.(exit.nodes());return exit.remove();})
        .attr("data-region-key", (d) => ctx.keyOf(d.r))
        .attr("aria-pressed", (d) => String(ctx.state.key === ctx.keyOf(d.r)))
        .attr(
          "aria-label",
          (d) =>
            `${ctx.areaName(d.r, true)}，${ctx.fmt(d.r.total)}有效票，占範圍${d.share.toFixed(2)}%，累計${d.cumulative.toFixed(2)}%`,
        )
        .attr(
          "title",
          (d) => `按票數排序至此，累計 ${d.cumulative.toFixed(2)}% 有效票`,
        )
        .on("click", (_, d) => ctx.selectRegion(ctx.keyOf(d.r), false))
        .on("pointerenter.cumulative focus.cumulative", (_, d) => {
          panel.querySelector("footer").textContent =
            `累積至第 ${d.rank} 名，涵蓋 ${d.cumulative.toFixed(2)}% 範圍有效票。`;
          const mark = [...ctx.$("#scatter").querySelectorAll(".bubble-unit")]
            .find(node => node.dataset.regionKey === ctx.keyOf(d.r));
          if (mark) {
            const box = mark.getBoundingClientRect();
            ctx.chartTip({ clientX: box.right, clientY: box.top }, d.r);
          }
        })
        .on("pointerleave.cumulative blur.cumulative", () => {
          panel.querySelector("footer").textContent =
            "占比與累積均以目前分析範圍有效票為分母。";
          ctx.$("#map-tooltip").hidden = true;
        })
        .on("keydown", function (event) {
          const buttons = [
              ...ctx.$("#bubble-rank-list").querySelectorAll("button"),
            ],
            index = buttons.indexOf(this);
          let next =
            event.key === "ArrowDown"
              ? Math.min(index + 1, buttons.length - 1)
              : event.key === "ArrowUp"
                ? Math.max(index - 1, 0)
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? buttons.length - 1
                    : null;
          if (next !== null) {
            event.preventDefault();
            buttons[next]?.focus();
          }
        });
    rows
      .select(".bubble-row-number")
      .text((d) => String(d.rank).padStart(2, "0"));
    rows.select(".bubble-row-name").text((d) => ctx.areaName(d.r, true));
    rows
      .select(".bubble-row-track i")
      .style("width", (d) => (d.r.total / ranking.rows[0].r.total) * 100 + "%")
      .style("background", (d) => ctx.fill(d.r, ctx.keyOf(d.r)));
    rows.select(".bubble-row-values b").text((d) => ctx.fmt(d.r.total));
    rows
      .select(".bubble-row-values small")
      .text((d) => `占 ${shareText(d.share)}%`);
    list
      .selectAll(".bubble-search-empty")
      .data(visible.length ? [] : [0])
      .join("p")
      .attr("class", "bubble-search-empty")
      .text("未找到符合地區；圖表範圍不變。可清除搜尋查看完整排行。");
    ctx.animateRankRows?.(rows.order().nodes(),rowBefore);
    syncPinnedRow();
    ctx.refreshLinkedMarks?.();
  }
  let countyFrame;
  let coastKey = "", coastNodes;
  function layout(records, rect, mode, coastFrame, tall = false) {
    if (mode !== "county") countyFrame = null;
    const signature = [
      mode,
      tall,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      ctx.state.e,
      coastFrame?.x, coastFrame?.width,
      coastFrame?.y,
      coastFrame?.height,
      ctx.state.county,
      ctx.isLeg(),
      records.map((r) => ctx.keyOf(r) + ":" + r.total).join("|"),
    ].join(";");
    if (signature === layoutSignature) return cached.map((d) => ({ ...d }));
    const max = Math.max(...records.map((r) => r.total)),
      nodes = records.map((r) => ({
        r,
        key: ctx.keyOf(r),
        radius: Math.sqrt(r.total / max) * 70,
      }));
    if (mode === "county") {
      countyFrame = countyBubbles(ctx,nodes,coastFrame || rect,tall && !!coastFrame);
      layoutSignature = signature;
      const reserve = rect.width > 760 ? Math.min(225, rect.width * .18) : 0;
      const fallback = {x:rect.x+reserve,y:rect.y,width:rect.width-reserve,height:Math.min(450,rect.height)};
      cached = countyFrame?.nodes || packVoteGroups(nodes, fallback, {partition:false});
      return cached.map(d=>({...d}));
    }
    if (mode === "geo" && !ctx.state.county && !ctx.isLeg()) {
      // The canonical solution is independent of panel dimensions.
      const key = ctx.state.e + ":" + nodes.map(d => d.key + ":" + d.r.total).join("|");
      const placed = coastFrame && coastKey === key ? coastNodes :
        coastLayout(nodes, coastFrame ? {x:0,y:0,width:850,height:540} : rect);
      if (placed && coastFrame) {
        coastKey = key;
        coastNodes = placed;
      }
      if (placed) {
        layoutSignature = signature;
        cached = coastFrame ? fitCoastalGroup(placed, coastFrame) : placed;
        return cached.map(d=>({...d}));
      }
    }
    if (mode === "rank") {
      const cols = Math.max(
          1,
          Math.ceil(Math.sqrt((nodes.length * rect.width) / rect.height)),
        ),
        rows = Math.ceil(nodes.length / cols),
        cell = Math.min(rect.width / cols, rect.height / rows),
        ordered = nodes.slice().sort((a, b) => b.r.total - a.r.total);
      ordered.forEach((d, i) => {
        d.x = ((i % cols) + 0.5) * cell;
        d.y = (Math.floor(i / cols) + 0.5) * cell;
        d.radius *= cell / 150;
      });
    } else if (mode === "geo") {
      const keyFor = d => ctx.isLeg() ? d.r.county + "/000" : d.key;
      const features = nodes.map(d => ctx.lodFeatures[0].get(keyFor(d))).filter(Boolean);
      const path = features.length && ctx.d3.geoPath(ctx.d3.geoMercator().fitSize(
        [rect.width,rect.height], { type:"FeatureCollection", features }));
      nodes.forEach((d) => {
        const feature = ctx.lodFeatures[0].get(keyFor(d)),
          p = feature ? path.centroid(feature) : [0,0];
        d.x = d.ax = p[0];
        d.y = d.ay = p[1];
      });
      ctx.d3
        .forceSimulation(nodes)
        .randomSource(ctx.d3.randomLcg(0.42))
        .force("x", ctx.d3.forceX((d) => d.ax).strength(0.25))
        .force("y", ctx.d3.forceY((d) => d.ay).strength(0.25))
        .force(
          "collision",
          ctx.d3.forceCollide((d) => d.radius + 4).iterations(3),
        )
        .stop()
        .tick(120)
        // Finish with collisions alone: the geographic tethers still push
        // small towns inside their larger neighbours at the end of settling.
        .force("x", null)
        .force("y", null)
        .velocityDecay(0.5)
        .tick(36);
    } else {
      const grouped = packVoteGroups(nodes, rect, { partition: mode === "bar" });
      layoutSignature = signature;
      cached = grouped;
      return grouped.map((d) => ({ ...d }));
    }
    const x0 = ctx.d3.min(nodes, (d) => d.x - d.radius - 3),
      x1 = ctx.d3.max(nodes, (d) => d.x + d.radius + 3),
      y0 = ctx.d3.min(nodes, (d) => d.y - d.radius - 3),
      y1 = ctx.d3.max(nodes, (d) => d.y + d.radius + 3),
      fit = Math.min(rect.width / (x1 - x0), rect.height / (y1 - y0));
    nodes.forEach((d) => {
      d.x = rect.x + rect.width / 2 + (d.x - (x0 + x1) / 2) * fit;
      d.y = rect.y + rect.height / 2 + (d.y - (y0 + y1) / 2) * fit;
      d.radius *= fit;
    });
    layoutSignature = signature;
    cached = nodes;
    return nodes.map((d) => ({ ...d }));
  }
  function coastLayout(nodes, rect) {
    const mainland = nodes.filter(d=>!islandCounties.includes(d.r.county));
    if (mainland.length < 3) return null;
    const mainlandGeometry = ctx.topojson.merge(ctx.topology,
      ctx.topology.objects.counties.geometries.filter(f=>!islandCounties.includes(f.properties.COUNTYCODE)));
    const island = ctx.d3.greatest(mainlandGeometry.coordinates.map(coordinates=>({type:"Polygon",coordinates})),ctx.d3.geoArea);
    if (!island) return null;
    const center = rect.x+rect.width*.53;
    const width = Math.min(rect.width*.69,rect.height*.68);
    const plot = {...rect,x:center-width/2,width};
    const projection = ctx.d3.geoMercator().fitExtent([[plot.x+4,plot.y+3],[plot.x+width-4,plot.y+plot.height-3]],island);
    const outline=[];
    for(const coordinates of island.coordinates[0]){
      const point=projection(coordinates);
      const last=outline.at(-1);
      if(!last || Math.hypot(point[0]-last[0],point[1]-last[1])>=1.35)outline.push(point);
    }
    const path=ctx.d3.geoPath(projection);
    mainland.forEach(d=>{
      const feature=ctx.geoByKey[d.key]?.f || ctx.lodFeatures[0].get(d.key);
      [d.ax,d.ay]=feature ? path.centroid(feature) : [center,plot.y+plot.height/2];
    });
    const packed=packIsland(mainland,outline,plot);
    if(packed.nodes.length!==mainland.length || packed.scale<=0)return null;
    const groups = islandCounties.map((county,i)=>{
      const items=nodes.filter(d=>d.r.county===county)
        .map(node=>({node,r:node.radius*packed.scale+1.5}));
      if(!items.length)return [];
      ctx.d3.packSiblings(items);
      const centerX=(Math.min(...items.map(d=>d.x-d.r))+Math.max(...items.map(d=>d.x+d.r)))/2;
      const groupTop = Math.min(...items.map(d => d.y - d.r));
      const centerY = (groupTop + Math.max(...items.map(d => d.y + d.r))) / 2;
      const x=plot.x-Math.min(46,rect.width*.07), y=plot.y+plot.height*(.29+i*.18);
      const inset = {county, x, top: y + groupTop - centerY};
      return items.map(d=>({...d.node,radius:d.r-1.5,x:x+d.x-centerX,y:y+d.y-centerY,inset}));
    });
    return [...packed.nodes,...groups.flat()];
  }

  // Fit the finished arrangement as a group. Moving circles independently
  // here would change the coastline and separate the inset labels from their disks.
  function fitCoastalGroup(nodes, frame) {
    const left = ctx.d3.min(nodes, d => d.x - d.radius);
    const right = ctx.d3.max(nodes, d => d.x + d.radius);
    const top = ctx.d3.min(nodes, d => d.y - d.radius);
    const bottom = ctx.d3.max(nodes, d => d.y + d.radius);
    const width = right - left;
    const height = bottom - top;
    const scale = Math.min(frame.width / width, frame.height / height);
    const x = value => frame.x + (frame.width - width * scale) / 2 + (value - left) * scale;
    const y = value => frame.y + (frame.height - height * scale) / 2 + (value - top) * scale;
    return nodes.map(node => ({
      ...node,
      x: x(node.x),
      y: y(node.y),
      radius: node.radius * scale,
      inset: node.inset && {...node.inset, x: x(node.inset.x), top: y(node.inset.top)},
    }));
  }

  function measure() {
    const { width: cw, height: ch } = ctx.chartDimensions(),
      records = ctx.overviewRecords(),
      bars = ctx.chartOptions.bubbleParty,
      showRanking = ctx.chartOptions.bubbleCompactView === "rank",
      outlined = !bars && ctx.chartOptions.bubbleLayout === "county",
      coast = !bars && !showRanking && (outlined || !ctx.state.county && !ctx.isLeg()),
      compact = showRanking && cw < 900,
      baseTop = ctx.chartToolsBottom() + 24,
      top = baseTop + (compact ? 36 : 0),
      rankWidth =
        showRanking && !compact ? Math.max(310, Math.min(440, cw * 0.34)) : 0,
      plotWidth = cw - rankWidth,
      // On wide panes the summary and legend sit to the left of the island.
      // The central lane can use their vertical space without covering them.
      tall = document.body.classList.contains("town-bubble-atlas") && ch >= 1040,
      coastFrame = coast && !ctx.dualMode && plotWidth >= 900 && ch - top >= 250
        ? outlined
          ? tall ? {x:plotWidth*.01, y:12, width:Math.min(plotWidth*.755,plotWidth*.99-276), height:ch-42}
            : {x:plotWidth*(ctx.state.county ? .35 : .255), y:0, width:plotWidth*(ctx.state.county ? .35 : .45), height:ch}
          : {x: plotWidth * .34, y: 10, width: plotWidth * .37, height: ch - 20}
        : null,
      bottom = ch - 105,
      rect = outlined && showRanking && !compact ? {
        x:plotWidth*.23, y:Math.max(18,baseTop), width:plotWidth*.74, height:Math.max(150,ch-baseTop-30),
      } : {
        x: 26,
        y: top + (bars ? 35 : 8),
        width: Math.max(80, plotWidth - 52),
        height: Math.max(90, bottom - top - (bars ? 35 : 8)),
      };
    return {cw,ch,records,bars,showRanking,compact,baseTop,top,rankWidth,plotWidth,coastFrame,bottom,rect,tall};
  }
  // On a cold landing, compute the coast packing in the controls task and
  // reuse it in the next task. Layout verifies its full signature on every draw.
  ctx.prepareBubbleLayout = () => {
    if (ctx.chartOptions.bubbleLayout !== "geo") return;
    const {records,rect,coastFrame} = measure();
    if (records.length && coastFrame) layout(records,rect,"geo",coastFrame);
  };
  // Link the geographic disks to their true rank and cumulative vote share.
  // Interpolate neither the input counts nor the plotted percentile values.
  function drawCoverage(svg, ranking, box) {
    svg.selectAll(".bubble-coverage").remove();
    const {rows}=ranking;
    if (!box || rows.length<5 || box.h<54) return null;
    const {h,w}=box;
    const g=svg.append("g").attr("class","bubble-coverage")
      .attr("transform","translate("+box.x+","+box.y+")")
      .attr("pointer-events","none").attr("aria-label","依有效票由多至少累計，分母為範圍有效票");
    const x=i=>i*w/rows.length, y=v=>h*(1-v/100);
    const ink="var(--v6-quiet)";
    const text=(px,py,anchor="start")=>g.append("text").attr("x",px).attr("y",py).attr("text-anchor",anchor);
    for(const v of [0,50,100]){
      g.append("path").attr("d","M0,"+y(v)+"h"+w).attr("stroke",ink)
        .attr("stroke-opacity",.35).attr("stroke-dasharray",v===50?"3 3":"none");
      text(w+8,y(v)+4).text(v+"%");
    }
    const path="M0,"+h+rows.map(d=>"L"+x(d.rank)+","+y(d.cumulative)).join("");
    g.append("path").attr("d",path+"V"+h+"Z").attr("fill",ink).attr("fill-opacity",.09);
    g.append("path").attr("d",path).attr("stroke","var(--v6-ink)").attr("stroke-width",1.6).attr("fill","none");
    text(0,h+21).text("0");
    text(w,h+21,"end").text(rows.length+" 地區");
    const note=text(0,-16).attr("class","coverage-caption");
    const line=g.append("path").attr("stroke","var(--v6-accent)").attr("stroke-dasharray","3 2");
    const dot=g.append("circle").attr("r",4).attr("fill","var(--v6-accent)");
    let last;
    const at = ev=>{
      const point=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(g.node().getScreenCTM().inverse());
      return rows[Math.max(0, Math.min(rows.length-1, Math.round(point.x*rows.length/w)-1))];
    };
    g.append("rect").attr("class","coverage-hit").attr("width",w).attr("height",h)
      .attr("fill","transparent").attr("pointer-events","all").style("cursor","crosshair")
      .on("pointermove",ev=>{
        const d=at(ev);
        if(last===d)return;
        last=d;
        ctx.setRegionHover(ctx.keyOf(d.r));
        ctx.readBubble(d.r);
      })
      .on("pointerleave",()=>{
        last=null;
        ctx.setRegionHover("");
        ctx.readBubble?.();
      })
      // Chrome rounds click coordinates to CSS pixels. On a short curve
      // adjacent ranks can be less than one pixel apart.
      .on("pointerdown",ev=>{last=at(ev);})
      .on("click",ev=>{
        ctx.setRegionHover("");
        ctx.selectRegion(ctx.keyOf((last || at(ev)).r),false);
      });
    return (rank)=>{
      const d=rows[rank-1]||rows[ranking.halfCount-1];
      const cx=x(d.rank),cy=y(d.cumulative);
      note.text("前 "+d.rank+" 地區 · 占範圍 "+d.cumulative.toFixed(2)+"%");
      line.attr("d","M"+cx+","+h+"V"+cy);
      dot.attr("cx",cx).attr("cy",cy);
    };
  }
  function draw() {
    const {cw,ch,records,bars,showRanking,compact,baseTop,top,rankWidth,plotWidth,coastFrame,bottom,rect,tall}=measure();
    const svg = ctx.d3
        .select("#scatter")
        .attr("viewBox", `0 0 ${cw} ${ch}`)
        .attr("data-bubble-workspace", "true");
    if (ctx.altMode !== "bubble-workspace" || !svg.node().querySelector(".bubble-stage")) {
      svg.node().replaceChildren();
      ctx.altMode = "bubble-workspace";
      svg.append("g").attr("class", "bubble-stage");
    }
    const signature =
      ctx.state.e + "|" + records.map((r) => ctx.keyOf(r)).join(",");
    if (signature !== scopeSignature) {
      scopeSignature = signature;
      query = "";
      ctx.$("#bubble-search").value = "";
    }
    ranking = rankVoteRegions(records);
    const previousLayout = layoutSignature;
    svg.selectAll(".unit.moving").classed("moving", false);
    const nodes = layout(records, rect, bars ? "bar" : ctx.chartOptions.bubbleLayout, coastFrame, tall);
    const outlined = !bars && ctx.chartOptions.bubbleLayout === "county" && !!countyFrame;
    svg.attr("data-bubble-fallback", ctx.chartOptions.bubbleLayout === "county" && !bars && !outlined ? "pack" : null);
    drawCountyFrame(svg, outlined ? countyFrame : null);
    // Anchor readings outside the complete (mainland + islands) bounding box.
    const rightEdge = outlined
      ? Math.max(...countyFrame.areas.map(area => area.bounds.x + area.bounds.w))
      : Math.max(...nodes.map(d=>d.x+d.radius));
    const room = plotWidth-rightEdge-48;
    reading.hidden=!coastFrame || room<222 || ch<310 || ctx.chartOptions.bubbleLayout === "county" && !outlined;
    pane.classList.toggle("side-reading", !reading.hidden);
    reading.querySelector(".bubble-curve")?.remove();
    let coverage;
    if (!reading.hidden) {
      reading.style.width=Math.min(room, Math.max(244, plotWidth*.21))+"px";
      const rows=new Map(ranking.rows.map((d,i)=>[ctx.keyOf(d.r),i+1]));
      const largest=ranking.rows[0]?.r;
      if(jumpSignature!==signature){
        jumpSignature=signature;
        rankJump.replaceChildren(new Option("依有效票順位定位地區",""),...ranking.rows.map(({r},i)=>new Option((i+1)+"　"+ctx.areaName(r,true)+" · "+ctx.fmt(r.total)+" 票",ctx.keyOf(r))));
      }
      rankJump.value=ctx.state.key||"";
      let last,lastStatus;
      ctx.readBubble = hovered=>{
        const row=hovered || ctx.records[ctx.state.key] || largest;
        if(!row)return;
        const rank=rows.get(ctx.keyOf(row));
        const status=row===ctx.records[ctx.state.key]?"固定查看":hovered?"游標讀數":"有效票最多";
        if (row===last && status===lastStatus) return;
        last=row; lastStatus=status;
        coverage?.(rank);
        if(!reading.firstElementChild?.matches(".bubble-data")){
          const data=document.createElement("div");
          data.className="bubble-data";
          reading.replaceChildren(data,rankJump);
        }
        reading.firstChild.innerHTML='<header>'+status+'<span>'+(rank ? '第 '+rank+' / '+rows.size+' 名' : '範圍外')+'</span></header>'+
          '<h3>'+ctx.esc(ctx.areaName(row,true))+'</h3><div class="bubble-total">'+ctx.fmt(row.total)+' <small>有效票</small></div>'+
          row.candidates.slice(0,3).map(c=>'<div class="bubble-share" style="--tone:'+ctx.color(c.party)+';--ratio:'+c.votes*100/row.total+'%"><span>'+partyIcon(c.party,ctx.state.e)+ctx.esc(c.name)+candidateMark(ctx,row,c)+'</span><b>'+ctx.pct(c.votes*100/row.total)+'</b></div>').join("")+
          '<footer>'+(row.candidates.length>1?'前兩名差距　'+ctx.marginOf(row).toFixed(2)+' 個百分點':'同額競選')+'</footer>';
      };
      ctx.readBubble();
      if(!outlined && ctx.atlasDesktop?.matches && ch>=435 && rows.size>=5){
        const width=parseFloat(reading.style.width);
        const curve=ctx.d3.select(reading).insert("svg",".bubble-jump")
          .attr("class","bubble-curve").attr("viewBox","0 0 "+width+" 122");
        coverage=drawCoverage(curve,ranking,{x:3,y:32,w:width-47,h:63});
        coverage?.(rows.get(ctx.keyOf(last)));
      }
    } else ctx.readBubble=null;
    const insets = [...new Map(nodes.filter(d=>d.inset).map(d=>[d.inset.county,d.inset])).values()];
    svg.selectAll(":scope > text.bubble-island-name").data(insets,d=>d.county).join("text")
      .attr("class","bubble-island-name")
      .attr("data-place-name","")
      .attr("x",d=>d.x)
      .attr("y",d=>d.top-6)
      .attr("text-anchor","middle")
      .attr("font-size",12)
      .attr("fill","var(--muted)")
      .attr("pointer-events","none")
      .text(d=>ctx.data.counties[d.county]);
    const units = svg
        .select(".bubble-stage")
        .selectAll(".unit")
        .data(nodes, (d) => d.key)
        .join((enter) => {
          const u = enter
            .append("g")
            .attr("class", "unit bubble-unit")
            .attr("transform", (d) => `translate(${d.x},${d.y})`);
          u.append("circle")
            .attr("class", "hit-area")
            .attr("fill", "transparent");

          u.append("circle").attr("class", "unit-shape");
          return u;
        });
    const positions =
      !outlined && previousLayout !== layoutSignature && !ctx.motionCross && motionDuration("layout")
        ? units
            .interrupt()
            .transition()
            .duration(ctx.motionCross ? 0 : motionDuration("layout"))
            .ease(ctx.d3.easeCubicOut)
        : units;
    if (positions !== units) {
      units.classed("moving", true);
      positions.on("end.labels interrupt.labels cancel.labels", function () { this.classList.remove("moving"); });
    }
    positions.attr("transform", (d) => `translate(${d.x},${d.y})`);
    units
      .attr("data-radius", (d) => d.radius)
      .attr("data-votes", (d) => d.r.total)
      .classed("light-fill", !["winner", "runner"].includes(ctx.state.metric));
    ctx.wireChart(units);
    // Share the gap between neighbours without intercepting another disk.
    units.select(".hit-area").attr("r", d => {
      if (previousLayout === layoutSignature && d.hitRadius != null) return d.hitRadius;
      if (d.radius>=12) return d.radius;
      let free=12-d.radius;
      for (const other of nodes) {
        if(other.key===d.key)continue;
        const dx=other.x-d.x,dy=other.y-d.y;
        if (Math.abs(dx)>24+other.radius || Math.abs(dy)>24+other.radius)continue;
        free=Math.min(free, (Math.hypot(dx,dy)-d.radius-other.radius)/2);
      }
      return d.hitRadius = d.radius+Math.max(0,free);
    });
    if (nodes.length === cached.length) nodes.forEach((d,i)=>{cached[i].hitRadius=d.hitRadius;});
    // A hover ring only needs to exist for the inspected disk.
    svg.selectAll(".unit-halo").remove();
    units.on("pointerenter.ring focus.ring",function(_,d) {
      if (!this.querySelector(".unit-halo")) ctx.d3.select(this).append("circle")
        .attr("class","unit-halo").attr("fill","none").attr("pointer-events","none")
        .attr("r",outlined?d.radius+3:Math.max(12,d.radius+4));
    }).on("pointerleave.ring blur.ring",function(){
      if (!this.matches(":hover,:focus-visible")) this.querySelector(".unit-halo")?.remove();
    });
    units
      .select(".unit-shape")
      .attr("r", (d) => d.radius)
      .attr("fill", (d) => ctx.fill(d.r, d.key))
      .attr("fill-opacity", 0.78);
    // A fixed diamond makes subpixel disks findable without inflating their area.
    const isSubpixel = d => outlined && d.radius < 1.45;
    units.each(function (d) {
      ctx.d3.select(this).selectAll(".bubble-location")
        .data(isSubpixel(d) ? [d] : [])
        .join("path").attr("class", "bubble-location")
        .attr("d", "M0,-1.95 1.95,0 0,1.95 -1.95,0Z")
        .attr("fill", n => ctx.fill(n.r, n.key));
    });
    const needsLocator = nodes.some(isSubpixel);
    svg
      .selectAll(".bubble-party-caption")
      .data(
        bars ? [...ctx.d3.group(nodes, (d) => d.r.candidates[0].party)] : [],
        (d) => d[0],
      )
      .join("text")
      .attr("class", "bubble-party-caption")
      .attr("x", (d) => d[1][0].groupX)
      .attr("y", rect.y + 15)
      .attr("text-anchor", "middle")
      .attr("fill", (d) => ctx.color(d[0]))
      .attr("font-size", 13)
      .attr("font-weight", 600)
      .text((d) => d[0] + " · " + d[1].length + " 地區");
    svg.selectAll(".bubble-pin-label").remove();
    const pin = nodes.find((d) => d.key === ctx.state.key);
    if (pin && reading.hidden && !outlined) {
      const name = ctx.areaName(pin.r, true),
        w = Math.min(plotWidth - 48, name.length * 13 + 22),
        x = Math.max(24, Math.min(plotWidth - w - 24, pin.x + pin.radius + 12)),
        y = Math.max(top + 58, Math.min(bottom - 32, pin.y - 34)),
        label = svg
          .append("g")
          .attr("class", "bubble-pin-label")
          .attr("pointer-events", "none");
      label
        .append("path")
        .attr("d", `M${pin.x},${pin.y}L${x + 8},${y + 24}`)
        .attr("stroke", "#304e60")
        .attr("fill", "none");
      label
        .append("rect")
        .attr("x", x)
        .attr("y", y)
        .attr("width", w)
        .attr("height", 28)
        .attr("rx", 3)
        .attr("fill", "white")
        .attr("stroke", "#bcc8d0");
      label
        .append("text")
        .attr("x", x + 10)
        .attr("y", y + 19)
        .attr("font-size", 13)
        .attr("fill", "#203c4d")
        .text(name);
    }
    panel.style.left = compact ? "14px" : cw - rankWidth + "px";
    panel.style.right = "12px";
    panel.style.top = (compact ? baseTop + 32 : top - 5) + "px";
    tabs.style.top = baseTop - 8 + "px";
    panel.style.bottom = "16px";
    panel.classList.toggle("compact", compact);
    if (showRanking) renderRows();
    else ctx.$("#bubble-rank-list").replaceChildren();
    drawLegend(nodes, plotWidth, false, needsLocator);
    legend.style.setProperty("--bubble-key-top", bottom + "px");
    ctx.$("#view-description").textContent = bars
      ? "依地區第一名分群 · 圓面積＝有效票，非政黨得票 · 完整排行可獨立開啟"
      : outlined ? "圓面積＝有效票 · 氣泡在所屬縣市內重新排列 · 分幅圓面積同尺度"
      : ctx.chartOptions.bubbleLayout === "county"
        ? "部分結果無法放進對應縣市輪廓，改為緊密排列；圓面積維持同尺度。"
      : ctx.chartOptions.bubbleLayout === "geo"
        ? insets.length
          ? "本島沿海岸輪廓排布 · 離島分列 · 圓面積＝有效票"
          : "近似地理、位置經避讓 · 圓面積＝有效票，非地表範圍"
        : ctx.chartOptions.bubbleLayout === "rank"
          ? "依有效票排序 · 所有圓使用同一面積比例"
          : "緊密排列，非地理位置 · 小地區可由地區排名精確查詢";
    ctx.$("#chart-coordinate").textContent = "VOTE SCALE / VALID BALLOTS";
    svg
      .attr("data-render-ready", "true")
      .attr("data-total-count", nodes.length);
  }
  function drawLegend(nodes, plotWidth, compact, needsLocator) {
    const colorLabel = ctx.state.metric === "winner" ? "各地第一名政黨" :
      ctx.state.metric === "runner" ? "各地第二名政黨" : ctx.metricDefinition().title;
    const max = ctx.d3.greatest(nodes, (d) => d.r.total),
      legend = ctx.$("#legend"),
      colorKey = [
        ...legend.querySelectorAll(
          ".legend-parties,.legend-ramp,.legend-ticks",
        ),
      ]
        .map((n) => n.outerHTML)
        .join("");
    if (!max) return;
    const countyMode = !ctx.chartOptions.bubbleParty && ctx.chartOptions.bubbleLayout === "county" && !!countyFrame;
    const radius = (v) => max.radius * Math.sqrt(v / max.r.total),
      values = [100, 1000, 10000, 50000, 100000, 200000, 500000, 1000000, 2000000]
        .filter((v) => v <= max.r.total && radius(v) <= 34)
        .slice(-3);
    let x = 14;
    const baseline = Math.ceil(2 * radius(values.at(-1) ?? 0)) + 4;
    const height = baseline + 19,
      items = values.map((v) => {
        const r = radius(v),
          cx = x + r;
        x += r * 2 + (countyMode ? 34 : 20);
        return `<circle data-votes="${v}" cx="${cx}" cy="${baseline - r}" r="${r}" fill="none" stroke="#6b7f8d"/><text x="${cx}" y="${baseline + 16}" text-anchor="middle" font-size="12" fill="#455f70">${v >= 10000 ? v / 10000 + "萬" : ctx.fmt(v)}</text>`;
      });
    const scaleNote = countyMode ? "主島與離島的圓面積同尺度" : "所有圓使用同一面積比例";
    const fallbackNote = !countyMode && !ctx.chartOptions.bubbleParty && ctx.chartOptions.bubbleLayout === "county"
      ? " · 緊密排列" : "";
    legend.innerHTML = `<div class="legend-title">圓面積＝有效票數${fallbackNote}</div><svg class="bubble-scale" role="img" aria-label="與圖中同一比例的票數面積圖例" width="${x}" height="${height}" viewBox="0 0 ${x} ${height}">${items.join("")}</svg><div class="bubble-color-key">${colorKey}</div><div class="legend-foot">顏色：${ctx.esc(colorLabel)} · ${scaleNote}${ctx.chartOptions.bubbleParty ? "。組別由各地第一名決定；圓大小並非該黨得票數。" : ""}</div>`;
    legend.classList.toggle("with-location-key", needsLocator);
    if (needsLocator) legend.insertAdjacentHTML("beforeend",
      '<div class="bubble-location-key"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 9 5 5 9 1 5Z"/></svg> 小圓的定位標記 · 可放大縣市讀取</div>');
    legend.classList.add("bubble-workspace-legend");
    legend.style.setProperty("--bubble-legend-width", plotWidth - 36 + "px");
    legend.classList.toggle("bubble-legend-compact", compact);
    if (compact)
      legend.innerHTML =
        '<div class="legend-title">圓面積＝有效票 · 完整地區排行在下方</div><div class="bubble-color-key">' +
        colorKey +
        "</div>";
  }
}
