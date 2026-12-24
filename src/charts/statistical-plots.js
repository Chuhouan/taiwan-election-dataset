import "../styles/v6-stat.css";
import { bindPointPicker, pointTarget } from "./point-picking.js";
import { partyIcon, partyEmblemURL } from "../ui/party-emblems.js";
import { motionDuration, animateMotion } from "../core/motion.js";
import { cumulativeRegions } from "../data/distributions.js";
import { install as installSwarm } from "./beeswarm.js";

// Read both Cartesian coordinates without leaving the observation. These
// guides never intercept events or participate in overlap resolution.
function coordinateReadout(svg, dots, pin, {left,bottom,right,top}, screen, format) {
  const guide = svg.append("g").attr("class","plot-measure").attr("pointer-events","none");
  const path = guide.append("path").attr("fill","none");
  const ring = guide.append("circle").attr("r",6).attr("fill","none");
  const labels = ["x","y"].map(() => {
    const text=guide.append("g");
    const plate=text.append("rect").attr("y",-10).attr("height",20).attr("rx",2);
    const value=text.append("text").attr("text-anchor","middle").attr("y",4);
    return {text,plate,value};
  });
  const fixed=dots.data().find(d=>d.key===pin);
  let last;
  function inspect(d) {
    if (last===d && d) return;
    last=d;
    guide.attr("visibility",d ? null : "hidden");
    if (!d) return;
    const [x,y]=screen(d);
    path.attr("d","M"+left+","+y+"H"+x+"V"+bottom);
    ring.attr("cx",x).attr("cy",y);
    const [a,b]=format(d);
    for(const [i,content] of [a,b].entries()){
      const {text,plate,value}=labels[i];
      value.text(content);
      const width=Math.ceil(value.node().getComputedTextLength())+12;
      plate.attr("x",-width/2).attr("width",width);
      const px=i ? Math.max(width/2+2,left-width/2-2) : Math.min(x,right+30-width/2);
      const py=i ? Math.max(top,y) : bottom+24;
      text.attr("transform","translate("+px+","+py+")");
    }
  }
  inspect(fixed);
  dots.on("pointermove.readout",function(ev){inspect(pointTarget(ev,this).__data__)})
    .on("pointerleave.readout",ev=>{if(!ev.relatedTarget?.matches?.(".scatter-dot,.ecdf-dot"))inspect(fixed);});
}

// Group observations into equal intervals in *display* space. On logarithmic
// axes this yields equal ratios, exactly like the spacing on the chart.
function marginalCounts(svg,nodes,{left,right,bottom,top},d3) {
  const marginal=svg.append("g").attr("class","marginal-rug").attr("pointer-events","none");
  for (const [key,start,end] of [["x",left,right],["y",top,bottom]]) {
    const count=Math.max(8,Math.floor((end-start)/10));
    const bins=Array(count).fill(0), step=(end-start)/count;
    for (const d of nodes) bins[Math.max(0,Math.min(count-1,Math.floor((d[key]-start)/step)))]++;
    const max=d3.max(bins), horizontal=key==="x";
    const mark=marginal.append("g").attr("data-axis",key).selectAll("rect").data(bins).join("rect")
      .attr("data-count",n=>n).attr("opacity",n=>.35+.6*n/max);
    if(horizontal) mark.attr("x",(_,i)=>start+i*step).attr("width",step-1)
      .attr("y",n=>top-4-17*n/max).attr("height",n=>17*n/max);
    else mark.attr("y",(_,i)=>start+i*step).attr("height",step-1)
      .attr("x",right+5).attr("width",n=>20*n/max);
  }
}

export function install(ctx) {
  installSwarm(ctx);
  Object.assign(ctx, { drawStatTemplate, decorateSwarmStatistics, drawStatScatter });
  function drawStatTemplate() {
    ctx.statFinding = null;
    const margins = !ctx.hasSharedBallot();
    const valueOf = margins ? ctx.marginOf : r => ctx.shareOf(r, ctx.state.candidate);
    const unit = margins ? " 個百分點" : "%";
    const subject = margins ? "前兩名差距" : ctx.state.candidate + "得票率";
    const reading = n => margins ? n.toFixed(2) + unit : ctx.pct(n);
    const rs = ctx.scoped().filter(r => Number.isFinite(valueOf(r))),
      host = ctx.chartDimensions(),
      cw = host.width,
      ch = host.height,
      svg = ctx.d3.select("#scatter").attr("viewBox", `0 0 ${cw} ${ch}`);
    const previous = new Map(svg.selectAll(".dumbbell-row").nodes()
      .map(el=>[el.dataset.regionKey,Number(el.dataset.rowY)]));
    svg.node().replaceChildren();
    const mode = ctx.state.distribution,
      candidate = ctx.state.candidate,
      other = ctx.statsOther,
      top = ctx.chartToolsBottom() + 48,
      left = mode === "dumbbell" ? (cw<580 ? 116 : 175) : (cw<580 ? 48 : 75),
      right = cw - (mode==="dumbbell" ? (cw<580 ? 78 : 124) : 35),
      bottom = ch - (mode === "box" && cw<1360 ? 82 : 56) - (ctx.dualMode ? 17 : 0),
      x = ctx.d3.scaleLinear().domain([0, 100]).range([left, right]);
    ctx.$("#stats-candidate").value = candidate;
    ctx.$("#stats-other").value = other;
    const plotColor = margins ? "var(--accent)" : ctx.color(ctx.national().candidates.find(c=>c.name===candidate)?.party);
    const narrow = cw<680;
    const upper = Math.max(10, Math.min(100,Math.ceil(((ctx.d3.max(rs,r=>ctx.shareOf(r,candidate))||0)+4)/10)*10));
    svg.style("--plot-color",plotColor);
    if (mode === "ecdf") {
      const nodes = cumulativeRegions(rs, valueOf, ctx.keyOf);
      ctx.ecdfValues = new Map(nodes.map((d) => [d.key, d]));
      const y = ctx.d3.scaleLinear().domain([0, 100]).range([bottom, top]);
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("data-axis", margins ? "margin" : "share")
        .attr("transform", `translate(0,${bottom})`)
        .call(ctx.d3.axisBottom(x).ticks(narrow ? 5 : 10).tickFormat((v) => v + (margins ? "" : "%")));
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("data-axis", "cumulative")
        .attr("transform", `translate(${left},0)`)
        .call(
          ctx.d3
            .axisLeft(y)
            .ticks(5)
            .tickSize(-(right - left))
            .tickFormat((v) => v + "%"),
        );
      // Keep a true right-continuous step, including ties and the two tails.
      const staircase = nodes.length ? ctx.d3.line().curve(ctx.d3.curveStepAfter)
        .x(d => x(d.x)).y(d => y(d.y))([{x:0,y:0},...nodes,{x:100,y:100}]) : null;
      const wash = svg.append("defs").append("linearGradient").attr("id","ecdf-wash")
        .attr("x2","0%").attr("y2","100%");
      wash.append("stop").attr("stop-color","var(--ink)").attr("stop-opacity",.105);
      wash.append("stop").attr("offset",1).attr("stop-color","var(--ink)").attr("stop-opacity",.015);
      svg.append("path").attr("d",staircase ? staircase+"L"+right+","+bottom+"Z" : null)
        .attr("fill","url(#ecdf-wash)").attr("pointer-events","none");
      svg.append("path").attr("class","ecdf-line").attr("d",staircase)
        .attr("fill","none").attr("stroke","var(--ink)").attr("stroke-width",1.8);
      // Locate the actual observations reaching the first and third quartiles.
      // The empirical staircase may jump over several thresholds at a tie.
      if(cw>=840 && bottom-top>260 && nodes.length>=12) {
        const flank=svg.append("g").attr("class","ecdf-flank").attr("pointer-events","none");
        for(const threshold of [25,75]){
          const sample=nodes.find(d=>d.y>=threshold);
          if(!sample) continue;
          const tx=x(sample.x),ty=y(threshold), dir=threshold===75 ? -1 : 1;
          if(tx+dir*148<left || tx+dir*148>right) continue;
          flank.append("path").attr("d","M"+tx+","+ty+"h"+dir*138);
          flank.append("text").attr("x",tx+dir*16).attr("y",ty+(dir>0 ? 18 : -9))
            .attr("text-anchor",dir===1?"start":"end").text("達 "+threshold+"%　"+reading(sample.x));
        }
      }
      const mid = nodes.find(d => d.y >= 50);
      if (mid) ctx.statFinding = {region:mid.r, text:ctx.areaName(mid.r,true)+" 的"+subject+"為 "+reading(mid.x)+"，有 "+ctx.pct(mid.y)+" 的地區不高於此值。"};
      if (mid && cw > 490 && bottom - top > 175) {
        const tx=x(mid.x),ty=y(50);
        const note = svg.append("g").attr("class","ecdf-half").attr("pointer-events","none");
        note.append("path").attr("d","M"+left+","+ty+"H"+tx+"V"+bottom)
          .attr("stroke","var(--accent)").attr("stroke-dasharray","4 4").attr("fill","none");
        const onRight = mid.x < 58;
        note.append("text").attr("x",tx+(onRight?18:-18)).attr("y",ty+(onRight?29:-18))
          .attr("text-anchor",onRight?"start":"end").text("累積達 50%").attr("fill","var(--muted)");
        note.append("text").attr("x",tx+(onRight?18:-18)).attr("y",ty+(onRight?60:-42))
          .attr("text-anchor",onRight?"start":"end").text(reading(mid.x))
          .attr("fill","var(--ink)").style("font","26px var(--v6-type, Georgia, serif)");
      }
      const dots = svg
        .selectAll(".ecdf-dot")
        .data(nodes)
        .join("circle")
        .attr("class", "ecdf-dot")
        .attr("cx", (d) => x(d.x))
        .attr("cy", (d) => y(d.y))
        .attr("r", (d) => (d.key === ctx.state.key ? 7 : 3))
        .attr("data-share", (d) => d.x)
        .attr("data-cumulative", (d) => d.y)
        .attr("fill", (d) => ctx.color(d.r.candidates[0].party));
      ctx.wireChart(dots);
      coordinateReadout(svg,dots,ctx.state.key,{left,bottom,right,top},
        d=>[x(d.x),y(d.y)],d=>[reading(d.x),ctx.pct(d.y)]);
      svg
        .append("text")
        .attr("x", left)
        .attr("y", top - 20)
        .attr("class", "scatter-label")
        .text("累積地區比例（%） · n=" + nodes.length);
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.esc(subject) +
        ' · 累積分布</div><div class="legend-foot">點色為各地第一名政黨，階梯保留同票率地區。</div>';
    } else if (mode === "histogram") {
      const bins = ctx.d3.bin().domain([0,100]).thresholds(ctx.d3.range(5,100,5))
        .value(valueOf)(ctx.scoped(true).filter(r => Number.isFinite(valueOf(r))));
      const selected = new Set(ctx.state.brushed);
      const selectedCount = bin => bin.filter(r => selected.has(ctx.keyOf(r))).length;
      const peak=ctx.d3.max(bins,b=>b.length)||1;
      const last = ctx.d3.max(bins.filter(b=>b.length),b=>b.x1)||100;
      const end=Math.min(100,Math.ceil((last+5)/10)*10);
      x.domain([0,end]);
      const y=ctx.d3.scaleLinear().domain([0,peak*1.07]).nice().range([bottom,top+20]);
      svg.append("g").attr("class","scatter-axis").attr("data-axis",margins ? "margin" : "share")
        .attr("transform","translate(0,"+bottom+")")
        .call(ctx.d3.axisBottom(x).ticks(narrow?5:10).tickPadding(9).tickFormat(v=>v+(margins ? "" : "%")));
      svg.append("g").attr("class","scatter-axis").attr("data-axis","count")
        .attr("transform","translate("+left+",0)")
        .call(ctx.d3.axisLeft(y).ticks(Math.min(5,peak)).tickSize(-(right-left)).tickPadding(9));
      const grad=svg.append("defs").append("linearGradient").attr("id","share-wash")
        .attr("x2","0%").attr("y2","100%");
      for(const [offset,alpha] of [[0,.84],[1,.48]])grad.append("stop").attr("offset",offset)
        .attr("stop-color",plotColor).attr("stop-opacity",alpha);
      svg.append("text").attr("class","scatter-label").attr("x",left).attr("y",top-16).text("地區數");
      const width=x(5)-x(0), pad=Math.min(5,width*.075), active=bins.filter(b=>b.x0<end);
      const valueText=b=>b.x0+unit+" ≤ "+subject+" "+(b.x1===100?"≤ ":"< ")+b.x1+unit+" · "+b.length+" 個地區";
      const modal = active.filter(b=>b.length===peak);
      if (modal.length) ctx.statFinding={text:subject+"最集中的區間　"+valueText(modal[0])+(modal.length>1?"（共 "+modal.length+" 個區間並列）":"")};
      function selectBin(b) {
        if(!b.length)return;
        if (selected.size === b.length && selectedCount(b) === b.length)
          ctx.$("#clear-brush").click();
        else ctx.selectSubrange(b.map(ctx.keyOf));
      }
      // Keep the parent distribution on the same y axis. The foreground
      // is the exact intersection, including selections spanning several bins.
      const subset = selected.size || ctx.filterActive;
      const foreground = b => subset ? selectedCount(b) : b.length;
      if (subset) {
        const ghost=svg.append("g").attr("class","histogram-universe").attr("pointer-events","none");
        ghost.selectAll("rect").data(active.filter(b=>b.length)).join("rect")
          .attr("x",b=>x(b.x0)+pad/2).attr("width",Math.max(1,width-pad))
          .attr("y",b=>y(b.length)).attr("height",b=>bottom-y(b.length))
          .attr("fill","var(--tint)").attr("stroke","var(--faint)").attr("stroke-opacity",.54);
      }
      const bars=svg.selectAll(".histogram-bin").data(active).join("rect")
        .attr("class","histogram-bin").attr("data-count",b=>b.length)
        .attr("x",b=>x(b.x0)+pad/2).attr("width",Math.max(1,width-pad))
        .attr("y",b=>y(b.length)).attr("height",b=>bottom-y(b.length))
        .attr("fill",b=>subset?"transparent":b.length===peak?plotColor:"url(#share-wash)")
        .attr("data-selected",foreground)
        .attr("stroke","none").attr("cursor","pointer")
        .attr("aria-pressed",b=>String(!!b.length && selectedCount(b)===b.length))
        .attr("role","button").attr("tabindex",b=>b.length?0:-1).attr("aria-label",valueText)
        .on("click",(_,b)=>selectBin(b))
        .on("keydown",(ev,b)=>{if(["Enter"," "].includes(ev.key)){ev.preventDefault();selectBin(b);}});
      const readout=svg.append("text").attr("class","scatter-label bin-readout")
        .attr("text-anchor","end").attr("x",right).attr("y",top-16);
      if(subset) svg.append("g").attr("class","histogram-active").attr("pointer-events","none")
        .selectAll("rect").data(active.filter(foreground)).join("rect")
        .attr("x",b=>x(b.x0)+pad/2).attr("width",Math.max(1,width-pad))
        .attr("y",b=>y(foreground(b))).attr("height",b=>bottom-y(foreground(b)))
        .attr("fill",plotColor);
      const inspect = (_,b) => readout.text(valueText(b)+(subset ? " · 已選 "+foreground(b) : ""));
      bars.on("pointerenter focus",inspect).on("pointerleave blur",()=>readout.text(""));
      const values=svg.append("g").attr("class","bin-totals").attr("pointer-events","none");
      for(const bin of active.filter(b=>b.length)){
        values.append("text").attr("text-anchor","middle").attr("class",bin.length===peak?"bin-peak":null)
          .attr("x",x(bin.x0)+width/2).attr("y",y(bin.length)-10)
          .text(subset && foreground(bin) && foreground(bin)!==bin.length && width>44 ? foreground(bin)+"/"+bin.length : bin.length);
      }
      const exact=selected.size && active.find(b=>b.length===selected.size && foreground(b)===b.length);
      const interval=exact ? exact.x0+unit+"–"+exact.x1+unit+" · " : "";
      const showMap=ctx.atlasDesktop?.matches && !ctx.dualMode && ctx.canShow("map");
      ctx.$("#legend").innerHTML = '<div class="legend-foot interval-readout">'+
        (subset ? interval+selected.size+" / "+bins.reduce((n,b)=>n+b.length,0)+
          ' 地區 <button type="button" class="hist-reset">清除篩選</button>'+
          (showMap && selected.size ? '<button class="hist-map" type="button">在地圖查看這 '+selected.size+' 區</button>' : '') :
          '點選直方柱篩選地區')+'</div>';
      const transfer=ctx.$("#legend .hist-map");
      if (transfer) transfer.onclick=ctx.viewSelectionOnMap;
      const reset=ctx.$("#legend .hist-reset");
      if(reset) reset.onclick=()=>ctx.$("#clear-brush").click();
    } else if (mode === "box") {
      const groups = Array.from(
          ctx.d3.group(rs, (r) => r.county),
          ([county, items]) => {
            const values = items
              .map((r) => ctx.shareOf(r, candidate))
              .sort(ctx.d3.ascending);
            return {
              county, items,
              name: ctx.data.counties[county],
              n: values.length,
              min: values[0],
              q1: ctx.d3.quantileSorted(values, 0.25),
              median: ctx.d3.quantileSorted(values, 0.5),
              q3: ctx.d3.quantileSorted(values, 0.75),
              max: values.at(-1),
            };
          },
        ).sort((a,b)=>b.median-a.median || a.county.localeCompare(b.county)),
        bx = ctx.d3
          .scaleBand()
          .domain(groups.map((d) => d.county))
          .range([left, right])
          .padding(0.4),
        y = ctx.d3.scaleLinear().domain([0, upper]).range([bottom, top]);
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("data-axis", "share")
        .attr("transform", `translate(${left},0)`)
        .call(
          ctx.d3
            .axisLeft(y)
            .ticks(5)
            .tickSize(-(right - left))
            .tickFormat((d) => d + "%"),
        );
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("data-axis", "county")
        .attr("transform", `translate(0,${bottom})`)
        .call(ctx.d3.axisBottom(bx).tickFormat((c) => ctx.data.counties[c]))
        .selectAll("text")
        .attr("transform", bx.step() >= 26 && bx.step() < 55 ? "rotate(-52)" : null)
        .style("writing-mode", bx.step() < 26 ? "vertical-rl" : null)
        .style("font-size", bx.step() < 26 ? Math.min(12, Math.floor(bx.step())) + "px" : null)
        .attr("dy", bx.step() < 26 ? "0" : bx.step() < 55 ? ".4em" : "1.2em")
        .attr("text-anchor", bx.step() < 26 ? "start" : bx.step() < 55 ? "end" : "middle");
      if(ctx.atlasDesktop?.matches && bx.step()>=36) {
        svg.selectAll(".box-size").data(groups).join("text")
          .attr("class","box-size").attr("text-anchor","middle")
          .attr("x",d=>bx(d.county)+bx.bandwidth()/2).attr("y",bottom+(bx.step()>=55 ? 42 : 67))
          .attr("font-size",12).attr("fill","var(--faint)").text(d=>"n="+d.n);
      }
      const bw=Math.min(47,bx.bandwidth()), off=(bx.bandwidth()-bw)/2;
      const base=ctx.shareOf(ctx.national(),candidate);
      if (Number.isFinite(base) && base<=upper) {
        const ref=svg.append("g").attr("class","box-national").attr("pointer-events","none");
        ref.append("path").attr("stroke","var(--accent)").attr("stroke-dasharray","5 4")
          .attr("d","M"+left+","+y(base)+"H"+right);
        ref.append("text").attr("class","scatter-label").attr("x",right).attr("y",top-15)
          .attr("text-anchor","end").text("虛線　全國 "+ctx.pct(base));
      }
      const marks = svg
        .selectAll(".county-box")
        .data(groups)
        .join("g")
        .attr("class", "county-box")
        .attr("data-county", (d) => d.county)
        .attr("data-region-key", (d) => d.county + "/000")
        .classed("selected", (d) => ctx.state.key.split("/")[0] === d.county)
        .attr("data-count", (d) => d.n)
        .attr("data-q1", (d) => d.q1)
        .attr("data-median", (d) => d.median)
        .attr("data-q3", (d) => d.q3)
        .attr("transform", (d) => "translate(" + bx(d.county) + ",0)")
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr(
          "aria-label",
          (d) =>
            d.name + " " + d.n + "地區；中位數" + d.median.toFixed(2) + "%",
        )
        .on("pointermove", (ev, d) => {
          const tip = ctx.$("#map-tooltip");
          const same = !tip.hidden && tip.dataset.boxCounty === d.county && tip.firstElementChild?.classList.contains("box-tip");
          ctx.chartTip(ev, ctx.records[d.county + "/000"]);
          if(same || tip.hidden) return;
          tip.dataset.boxCounty=d.county;
          tip.innerHTML =
            '<div class="tip-place box-tip">' +
            ctx.esc(d.name) +
            "</div><p>" +
            d.n +
            " 個地區 · 等權分布</p><p>Q1 " +
            d.q1.toFixed(2) +
            "% · 中位數 " +
            d.median.toFixed(2) +
            "% · Q3 " +
            d.q3.toFixed(2) +
            "%</p>";
        })
        .on("pointerleave", () => {
          ctx.$("#map-tooltip").hidden = true;
        })
        .on("click", (_, d) => ctx.selectRegion(d.county + "/000", false))
        .on("keydown", (ev, d) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            ctx.selectRegion(d.county + "/000", false);
          }
        });
      marks.filter(d=>d.n===1).append("circle").attr("class","singleton-observation")
        .attr("cx",bx.bandwidth()/2).attr("cy",d=>y(d.median)).attr("r",5)
        .attr("fill","var(--ink)");
      const widest=ctx.d3.greatest(groups.filter(d=>d.n>1),d=>d.q3-d.q1);
      if (widest) ctx.statFinding={text:widest.name+" 的中間一半地區分布最廣　"+candidate+" 得票率 "+ctx.pct(widest.q1)+" 至 "+ctx.pct(widest.q3)+"，相差 "+(widest.q3-widest.q1).toFixed(2)+" 個百分點。"};
      else if (groups.length) ctx.statFinding={text:"每個縣市僅有一個觀測值。切換至鄉鎮市區可查看縣市內部分布。"};
      // Give every box its complete column as a stable pointer target.
      marks.insert("rect",":first-child").attr("class","county-column").attr("y",top)
        .attr("width",bx.bandwidth()).attr("height",Math.max(0,bottom-top)).attr("fill","transparent");
      const boxes=marks.filter(d=>d.n>1);
      boxes.append("path").attr("class","whisker").attr("fill","none").attr("stroke","var(--ink-2)")
        .attr("d",d=>{
          const x=bx.bandwidth()/2;
          return "M"+x+","+y(d.max)+"V"+y(d.min)+[d.max,d.min].map(v=>"M"+(x-bw*.22)+","+y(v)+"h"+(bw*.44)).join("");
        });
      boxes.append("rect").attr("class","box-quartiles").attr("x",off).attr("width",bw)
        .attr("y",d=>y(d.q3)).attr("height",d=>Math.max(1,y(d.q1)-y(d.q3)))
        .attr("rx",2).attr("fill",plotColor).attr("stroke",plotColor);
      if (bw>=20) boxes.each(function(group){
        // Horizontal offset is only for separation. Heights are raw observed shares.
        const sequence=group.items.map(item=>ctx.shareOf(item,candidate)).sort(ctx.d3.ascending);
        ctx.d3.select(this).append("g").attr("class","box-sample").attr("pointer-events","none")
          .selectAll("circle").data(sequence).join("circle")
          .attr("cx",(_,i)=>off+bw*(.14+.72*((i*.61803398875+.5)%1)))
          .attr("cy",v=>y(v)).attr("r",1.9).attr("fill",plotColor);
      });
      boxes.append("path").attr("class","box-median")
        .attr("d",d=>"M"+off+","+y(d.median)+"h"+bw)
        .attr("stroke","var(--ink)").attr("stroke-width",2.4);
      if(bx.step()>=44){
        boxes.append("text").attr("class","box-readout").attr("text-anchor","middle")
          .attr("x",bx.bandwidth()/2).attr("y",d=>y(d.max)-12)
          .text(d=>d.median.toFixed(1)+"%");
      }
      const chosen=ctx.records[ctx.state.key];
      if (chosen && chosen.town!=="000" && rs.includes(chosen)) {
        marks.filter(d=>d.county===chosen.county).append("circle").attr("class","box-pinned")
          .attr("cx",bx.bandwidth()/2).attr("cy",y(ctx.shareOf(chosen,candidate)))
          .attr("r",5).attr("fill","var(--accent)");
      }
      marks
        .append("title")
        .text(
          (d) =>
            d.name +
            " n=" +
            d.n +
            "；Q1 " +
            d.q1.toFixed(2) +
            "；中位數 " +
            d.median.toFixed(2) +
            "；Q3 " +
            d.q3.toFixed(2),
        );
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.esc(candidate) +
        ' · 各縣市地區分布</div><div class="legend-foot">' + (innerWidth>=1024 && !ctx.dualMode ? "兩端為最低與最高值 · n＝1 僅標單點" : "箱內線與標值為中位數，箱體為中間一半，兩端為最低與最高值 · 單點表示僅一個地區。") + (bw>=20 && widest ? " · 小點為各地得票率" : "") + '</div>';
    } else {
      const limit = Math.max(1, Math.min(20, Math.floor((bottom - top) / 28))),
        visible = rs
          .slice()
          .sort((a, b) => b.total - a.total)
          .slice(0, limit),
        extent = ctx.d3.extent(
          visible.flatMap((r) => [
            ctx.shareOf(r, candidate),
            ctx.shareOf(r, other),
          ]),
        );
      if (extent.every(Number.isFinite))
        x.domain([
          Math.max(0, Math.floor(extent[0] / 10) * 10 - 10),
          Math.min(100, Math.ceil(extent[1] / 10) * 10 + 10),
        ]);
      const delta=r=>ctx.shareOf(r,candidate)-ctx.shareOf(r,other);
      if (ctx.pairOrder==="lead") visible.sort((a,b)=>delta(b)-delta(a));
      if (ctx.pairOrder==="gap") visible.sort((a,b)=>Math.abs(delta(b))-Math.abs(delta(a)));
      const y = ctx.d3
          .scaleBand()
          .domain(visible.map(ctx.keyOf))
          .range([top, bottom])
          .padding(0.35),
        ca = ctx.records["00000/000"].candidates.find(
          (c) => c.name === candidate,
        ),
        cb = ctx.records["00000/000"].candidates.find((c) => c.name === other);
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("transform", `translate(0,${bottom})`)
        .call(
          ctx.d3
            .axisBottom(x)
            .ticks(5)
            .tickFormat((d) => d + "%"),
        );
      const labelY = top-9;
      for (const [at,txt,anchor] of [[left-14,"地區","end"],[cw-20,narrow?"差值":"A − B（百分點）","end"]])
        svg.append("text").attr("class","scatter-label").attr("x",at).attr("y",labelY).attr("text-anchor",anchor).text(txt);
      const key=svg.append("g").attr("class","pair-key");
      let keyX=left+10;
      for(const [code,c] of [["A",ca],["B",cb]]){
        key.append("circle").attr("cx",keyX).attr("cy",labelY-5).attr("r",5).attr("fill",ctx.color(c.party));
        const title=key.append("text").attr("class","scatter-label").attr("x",keyX+10).attr("y",labelY).text(narrow?code:code+"　"+c.name);
        keyX+=title.node().getComputedTextLength()+36;
      }
      const cy=r=>y(ctx.keyOf(r))+y.bandwidth()/2;

      const widest=ctx.d3.greatest(visible,r=>Math.abs(delta(r)));
      if (widest) ctx.statFinding={region:widest,text:"圖中 "+visible.length+" 地區相差最大　"+ctx.areaName(widest,true)+"　"+candidate+" − "+other+" 為 "+ctx.sign(delta(widest))+" 個百分點。"};
      const marks = svg
        .selectAll(".dumbbell-row")
        .data(visible)
        .join("g")
        .attr("class", "dumbbell-row")
        .attr("data-region-key",ctx.keyOf)
        .classed("mark-selected",r=>ctx.keyOf(r)===ctx.state.key)
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr(
          "aria-label",
          (r) =>
            ctx.areaName(r, true) +
            " " +
            candidate +
            " " +
            ctx.pct(ctx.shareOf(r, candidate)) +
            "；" +
            other +
            " " +
            ctx.pct(ctx.shareOf(r, other)),
        )
        .on("click", (_, r) => ctx.selectRegion(ctx.keyOf(r), false))
        .on("keydown", (ev, r) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            ctx.selectRegion(ctx.keyOf(r), false);
          }
        });
      marks.attr("data-row-y",cy).each(function (r) {
        const distance=previous.get(ctx.keyOf(r))-cy(r);
        if(distance)animateMotion(this,"pair-sort",[
          {transform:"translateY("+distance+"px)"},{transform:"translateY(0)"}
        ],"data",{duration:360});
      });
      marks.append("rect").attr("class","row-hit").attr("fill","transparent")
        .attr("x",12).attr("width",cw-24).attr("y",r=>cy(r)-y.step()/2).attr("height",y.step());
      marks.append("path").attr("d",r=>"M"+left+","+cy(r)+"H"+right)
        .attr("stroke","var(--line)").attr("stroke-dasharray","2 4").attr("fill","none");
      marks.append("text").attr("x",cw-20).attr("y",r=>cy(r)+5)
        .attr("text-anchor","end").attr("class","pair-delta").text(r=>ctx.sign(delta(r)));
      if (cw>=760) {
        for (const name of [candidate,other]) {
          marks.append("text").attr("class","pair-value")
            .attr("y",r=>cy(r)+5)
            .attr("x",r=>x(ctx.shareOf(r,name))+((delta(r)>=0)===(name===candidate)?12:-12))
            .attr("text-anchor",r=>(delta(r)>=0)===(name===candidate)?"start":"end")
            .text(r=>ctx.pct(ctx.shareOf(r,name)));
        }
      }
      marks.append("title").text(r=>ctx.areaName(r,true)+"　"+candidate+" "+ctx.pct(ctx.shareOf(r,candidate))+"　"+other+" "+ctx.pct(ctx.shareOf(r,other)));
      marks
        .append("line")
        .attr("x1", (r) => x(ctx.shareOf(r, candidate)))
        .attr("x2", (r) => x(ctx.shareOf(r, other)))
        .attr("y1", (r) => y(ctx.keyOf(r)) + y.bandwidth() / 2)
        .attr("y2", (r) => y(ctx.keyOf(r)) + y.bandwidth() / 2)
        .attr("stroke", r=>ctx.color((delta(r)>0?ca:cb).party))
        .attr("stroke-opacity", .45)
        .attr("stroke-width", 4);
      for (const [name, c] of [
        [candidate, ca],
        [other, cb],
      ])
        marks
          .append("circle")
          .attr("cx", (r) => x(ctx.shareOf(r, name)))
          .attr("cy", (r) => y(ctx.keyOf(r)) + y.bandwidth() / 2)
          .attr("r", 5.25)
          .attr("fill", ctx.color(c.party));
      marks
        .append("text")
        .attr("class", "scatter-label")
        .attr("x", left - 12)
        .attr("y", (r) => y(ctx.keyOf(r)) + y.bandwidth() / 2 + 4)
        .attr("text-anchor", "end")
        .text((r) => ctx.areaName(r, cw>=580));
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.esc(candidate) +
        " 與 " +
        ctx.esc(other) +
        ' · 得票率</div><div class="legend-foot">目前範圍有效票最多的' +
        visible.length +
        " 個地區 · 正值為 A 較高，負值為 B 較高。</div>";
    }
    ctx.$("#view-description").textContent = {
      histogram: "得票率分布直方圖",
      ecdf: "地區得票率累積分布",
      box: "縣市內部地區差異",
      dumbbell: "候選人得票率啞鈴圖",
    }[mode];
  }
  function decorateSwarmStatistics() {
    ctx.d3
      .select("#scatter")
      .selectAll(".swarm-dot")
      .attr("fill", (d) =>
        ctx.scatterSettings.neutral
          ? d.key === ctx.state.key
            ? "#172331"
            : "#9aa9b3"
          : ctx.color(d.r.candidates[0].party),
      );
    const rs = ctx.scoped(),
      cw = ctx.chartDimensions().width,
      ch = ctx.chartDimensions().height,
      x = ctx.d3
        .scaleLinear()
        .domain([
          0,
          Math.max(10, ctx.d3.max(rs, (r) => ctx.marginOf(r)) * 1.06),
        ])
        .nice()
        .range([ctx.atlasDesktop?.matches && cw>900 ? 114 : 78, cw - 45]),
      sorted = rs.map((r) => ctx.marginOf(r)).sort(ctx.d3.ascending),
      svg = ctx.d3.select("#scatter");
    const top = ctx.chartToolsBottom() + 62,
      values = [0.25, 0.5, 0.75].map((q) => ctx.d3.quantileSorted(sorted, q));
    if (!rs.length) return;
    svg
      .insert("rect", ":first-child")
      .attr("class", "swarm-iqr-band")
      .attr("x", x(values[0]))
      .attr("y", top)
      .attr("width", Math.max(0, x(values[2]) - x(values[0])))
      .attr("height", Math.max(0, ch - 65 - top))
      .attr("fill", "#956b33")
      .attr("opacity", 0.055)
      .attr("pointer-events", "none");
    const align = x(values[1])-x(values[0])>132 && x(values[2])-x(values[1])>132 && x(values[0])>78 && x(values[2])<cw-74;
    const partyLabels=svg.selectAll(".swarm-party");
    if (partyLabels.size()<=6 && !ctx.scatterSettings.neutral) partyLabels.each(function(){
      const source=partyEmblemURL(this.textContent,ctx.state.e);
      if (!source) return;
      const px=Number(this.getAttribute("x"))-this.getComputedTextLength()-19;
      if (px<2) return;
      svg.append("image").attr("href",source).attr("width",15).attr("height",15)
        .attr("x",px).attr("y",Number(this.getAttribute("y"))-12).attr("pointer-events","none");
    });
    values.forEach((value, i) => {
      svg
        .append("line")
        .attr("class", "swarm-quantile-line swarm-quantile")
        .attr("data-q", [0.25,0.5,0.75][i])
        .attr("data-quantile", [0.25, 0.5, 0.75][i])
        .attr("data-value", value)
        .attr("x1", x(value))
        .attr("x2", x(value))
        .attr("y1", top)
        .attr("y2", ch - 65)
        .attr("stroke", i === 1 ? "#956b33" : "#a0aab3")
        .attr("stroke-width", i === 1 ? 1.5 : 1)
        .attr("stroke-dasharray", i === 1 ? null : "4 4")
        .attr("pointer-events", "none");
      const labelX=align ? x(value) : 78 + ((cw - 123) * i) / 2;
      const label=svg.append("text").attr("class","swarm-quantile-label")
        .attr("x",labelX).attr("y",top-18)
        .attr("text-anchor",align ? "middle" : i===0 ? "start" : i===1 ? "middle" : "end")
        .attr("data-q",i).attr("pointer-events","none");
      label.append("tspan").attr("class","quantile-title").text(["Q1 ","中位數 ","Q3 "][i]);
      label.append("tspan").attr("class","quantile-number").text(value.toFixed(2));
      if (cw>=600) label.append("tspan").attr("class","quantile-unit").text(" 個百分點");
      svg.append("path").attr("class","quantile-tether").attr("pointer-events","none")
        .attr("d","M"+labelX+","+(top-10)+"L"+x(value)+","+top);
    });
  }
  function drawStatScatter(
    target = null,
    dimensions = null,
    publication = false,
  ) {
    const legendSpacing = !ctx.dualMode && document.documentElement.dataset.page === "explore" ? 12 : 0;
    const host = dimensions || ctx.chartDimensions(),
      cw = Math.max(300, host.width),
      ch = Math.max(300, host.height),
      svg = (target || ctx.d3.select("#scatter")).attr(
        "viewBox",
        `0 0 ${cw} ${ch}`,
      );
    const savedDots = !publication && ctx.altMode === "scatter-continuous" && svg.attr("data-scatter-election") === ctx.state.e
      ? svg.selectAll(".scatter-dot").nodes() : [];
    ctx.d3.selectAll(savedDots).interrupt("coordinates").remove();
    svg.selectAll("*").interrupt();
    svg.node().replaceChildren();
    if (!publication) { ctx.altMode = "scatter-continuous"; svg.attr("data-scatter-election",ctx.state.e); }
    const rs = ctx.scoped(),
      left = 70,
      right = cw - 38,
      top = publication ? 65 : ctx.chartToolsBottom() + 62 + legendSpacing,
      bottom = ch - (ctx.dualMode && !publication ? 104 : 78),
      settings = ctx.scatterSettings;
    const eligible = rs.filter((r) =>
      ["x", "y"].every(
        (k) =>
          Number.isFinite(ctx.axisValue(r, ctx.axes[k])) &&
          (settings[k + "Scale"] !== "log" ||
            ctx.axisValue(r, ctx.axes[k]) > 0),
      ),
    );
    // Zoom in linear or log screen coordinates without changing the cohort.
    // Explicit axis limits, exports and the complete view always take priority.
    const canFocus = ctx.atlasDesktop?.matches && !publication && eligible.length >= 12 &&
      ["xMin","xMax","yMin","yMax"].every(k=>settings[k]==="");
    const focus = canFocus && ctx.scatterFocus;
    function scale(k) {
      const values = eligible.map((r) => ctx.axisValue(r, ctx.axes[k])),
        extent = ctx.d3.extent(values);
      let lo =
          settings[k + "Min"] === ""
            ? (extent[0] ?? (settings[k + "Scale"] === "log" ? 1 : 0))
            : Number(settings[k + "Min"]),
        hi =
          settings[k + "Max"] === ""
            ? (extent[1] ?? 10)
            : Number(settings[k + "Max"]);
      if (!(hi > lo)) {
        hi = lo + (settings[k + "Scale"] === "log" ? Math.max(1, lo) : 1);
      }
      const result = (
        settings[k + "Scale"] === "log"
          ? ctx.d3.scaleLog()
          : ctx.d3.scaleLinear()
      ).domain([lo, hi]);
      if (settings[k + "Min"] === "" && settings[k + "Max"] === "")
        result.nice();
      if (focus) {
        const sorted=values.sort((a,b)=>a-b);
        const bounds=[.05,.95].map(q=>result(ctx.d3.quantileSorted(sorted,q)));
        const pad=(bounds[1]-bounds[0])*.06;
        if(pad>0) {
          result.windowBounds=[Math.max(0,bounds[0]-pad), Math.min(1,bounds[1]+pad)];
          result.domain(result.windowBounds.map(result.invert));
        }
      }
      return result;
    }
    const x = scale("x").range([left, right]),
      y = scale("y").range([bottom, top]),
      radius = ctx.d3
        .scaleSqrt()
        .domain([0, ctx.d3.max(rs, (r) => r.total) || 1])
        .range([0, Math.min(20, cw / 32)]),
      palette = ctx.countyColorScale(),
      inside = (r) => {
        const xv = ctx.axisValue(r, ctx.axes.x),
          yv = ctx.axisValue(r, ctx.axes.y);
        return (
          xv >= x.domain()[0] &&
          xv <= x.domain()[1] &&
          yv >= y.domain()[0] &&
          yv <= y.domain()[1]
        );
      },
      visible = eligible.filter(inside);
    if (!publication) {
      const button = ctx.$("#scatter-focus");
      button.hidden=!canFocus;
      button.textContent = focus ? "顯示全部" : "聚焦點群";
      button.dataset.viewport = focus ? "focus" : "full";
      button.title = "各軸按第 5 至 95 百分位留邊放大，分析範圍不變";
      button.setAttribute("aria-pressed",String(!!focus));
      let status = button.nextElementSibling;
      if (!status?.matches(".scatter-count")) {
        status=document.createElement("span");
        status.className="scatter-count";
        button.after(status);
      }
      status.hidden = !focus && rs.length === visible.length;
      if (focus) {
        const pinned = eligible.find(r=>ctx.keyOf(r)===ctx.state.key);
        if (pinned && !inside(pinned)) button.title = "顯示全部並找回固定地區";
      }
      status.textContent="顯示 "+visible.length+"／"+rs.length+(visible.length<rs.length?" · 圖外 "+(rs.length-visible.length):"")+
        (ctx.state.key && rs.some(r=>ctx.keyOf(r)===ctx.state.key) && !visible.some(r=>ctx.keyOf(r)===ctx.state.key) ? " · 固定地區未顯示" : "");
      if(canFocus) {
        const [a,b]=x.windowBounds || [0,1];
        const gauge=document.createElement("i");
        gauge.title="橫軸可見區間占全域的位置";
        gauge.style.background="linear-gradient(to right,var(--v6-rule) "+a*100+"%,currentColor "+a*100+"% "+b*100+"%,var(--v6-rule) "+b*100+"%)";
        status.prepend(gauge);
      }
    }
    // A locator for BOTH axes, including custom log scales. It never
    // changes the filter or removes records from the statistics.
    if (focus) {
      const [x0,x1]=x.windowBounds || [0,1], [y0,y1]=y.windowBounds || [0,1];
      const locator=ctx.d3.select("#scatter-focus + .scatter-count").insert("svg",":first-child")
        .attr("viewBox","0 0 44 28").attr("width",44).attr("height",28)
        .attr("aria-label","聚焦區域在完整座標中的位置").attr("role","img");
      locator.append("rect").attr("width",44).attr("height",28).attr("rx",3).attr("fill","var(--rule)");
      locator.append("rect").attr("x",1+42*x0).attr("y",1+26*(1-y1))
        .attr("width",42*(x1-x0)).attr("height",26*(y1-y0))
        .attr("fill","var(--hot)").attr("fill-opacity",.32).attr("stroke","var(--hot)");
    }
    const clipId = publication
      ? "publication-scatter-clip"
      : "scatter-plot-clip";
    svg
      .append("defs")
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("x", left-21)
      .attr("y", top-21)
      .attr("width", right-left+42)
      .attr("height", Math.max(1,bottom-top+42));
    const plot = svg
      .append("g")
      .attr("class", "scatter-plot")
      .attr("clip-path", "url(#" + clipId + ")");
    const density = !publication && ctx.atlasDesktop?.matches && visible.length >= 50 && cw >= 670;
    if (density) {
      const contours=ctx.d3.contourDensity()
        .size([cw,ch]).bandwidth(Math.min(22,Math.max(12,(bottom-top)/16)))
        .x(r=>x(ctx.axisValue(r,ctx.axes.x))).y(r=>y(ctx.axisValue(r,ctx.axes.y)))
        .thresholds(7)(visible);
      svg.append("defs").append("clipPath").attr("id","scatter-field").append("rect")
        .attr("x",left).attr("y",top).attr("width",right-left).attr("height",bottom-top);
      plot.append("g").attr("clip-path","url(#scatter-field)").attr("class","scatter-density").attr("pointer-events","none")
        .selectAll("path").data(contours).join("path").attr("d",ctx.d3.geoPath())
        .attr("fill-opacity",(_,i)=>.045+.012*i).attr("stroke-opacity",(_,i)=>.16+.04*i);
    }
    for (const dot of savedDots) plot.node().append(dot);
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("data-axis", ctx.axes.x)
      .attr("transform", `translate(0,${bottom})`)
      .call(
        ctx.d3
          .axisBottom(x).tickPadding(18)
          .ticks(cw < 520 ? 4 : 6, settings.xScale === "log" ? "~g" : undefined),
      );
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("data-axis", ctx.axes.y)
      .attr("transform", `translate(${left},0)`)
      .call(
        ctx.d3
          .axisLeft(y)
          .ticks(5, settings.yScale === "log" ? "~g" : undefined)
          .tickSize(-(right - left)),
      )
      .call((g) => g.select(".domain").remove());
    if (publication || !ctx.$("#chart-pane>.plot-axis-select")) svg
      .append("text")
      .attr("class", "scatter-label axis-edit")
      .attr("role","button").attr("tabindex",0)
      .attr("aria-label","切換Y軸")
      .on("click keydown",ev=>{
        if(ev.type==="keydown" && ev.key!=="Enter" && ev.key!==" ")return;
        ev.preventDefault();
        const field=ctx.$("#axis-y");
        field.focus({preventScroll:true});
        try {field.showPicker?.()} catch { /* Native select stays focused. */ }
      })
      .attr("x", left)
      .attr("y", top - 41)
      .text(
        ctx.labels[ctx.axes.y] +
          (ctx.axes.y === "share" ? " · " + ctx.state.candidate : "") +
          (settings.yScale === "log" ? " · 對數" : "")+" ▾",
      );
    if (publication || !ctx.$("#chart-pane>.plot-axis-select")) svg
      .append("text")
      .attr("class", "scatter-label axis-edit")
      .attr("role","button").attr("tabindex",0)
      .attr("aria-label","切換X軸")
      .on("click keydown",ev=>{
        if(ev.type==="keydown" && ev.key!=="Enter" && ev.key!==" ")return;
        ev.preventDefault();
        const field=ctx.$("#axis-x");
        field.focus({preventScroll:true});
        try {field.showPicker?.()} catch { /* Native select stays focused. */ }
      })
      .attr("x", right)
      .attr("y", bottom + 57)
      .attr("text-anchor", "end")
      .text(
        ctx.labels[ctx.axes.x] +
          (ctx.axes.x === "share" ? " · " + ctx.state.candidate : "") +
          (settings.xScale === "log" ? " · 對數" : "")+" ▾",
      );
    const notes=[];
    if(density) notes.push("等高線：地區密度");
    if (settings.quadrants && eligible.length) {
      for (const k of ["x", "y"]) {
        const median = ctx.d3.median(eligible, (r) =>
          ctx.axisValue(r, ctx.axes[k]),
        );
        if (median < (k==="x"?x:y).domain()[0] || median > (k==="x"?x:y).domain()[1]) continue;
        plot
          .append("line")
          .attr("class", "quadrant-reference")
          .attr("x1", k === "x" ? x(median) : left)
          .attr("x2", k === "x" ? x(median) : right)
          .attr("y1", k === "y" ? y(median) : top)
          .attr("y2", k === "y" ? y(median) : bottom)
          .attr("stroke", "#956b33")
          .attr("stroke-dasharray", "4 4")
          .attr("data-median", median);
        if(!publication && !ctx.dualMode && cw>=820) {
          const vertical=k==="x", key=ctx.axes[k];
          const value=key==="votes" ? ctx.fmt(median)+" 票" : median.toFixed(2)+(key==="margin"?" 個百分點":"%");
          const label=svg.append("text").attr("class","median-tag")
            .attr("x",vertical?Math.max(left+85,Math.min(right-85,x(median))):left+8)
            .attr("y",vertical?top-37:Math.min(bottom-8,Math.max(top+16,y(median)-6)))
            .attr("text-anchor",vertical?"middle":"start")
            .attr("pointer-events","none").text("中位數 "+value);
          if(vertical && x(median)<left+280)label.attr("x",left+280);
        }
      }
      if(ctx.dualMode || cw<820) notes.push("虛線：範圍中位數（地區等權）");
    }
    if (notes.length) svg.append("text").attr("class","scatter-label")
      .attr("x",left).attr("y",top-23).text(notes.join("　·　"));
    if (settings.trend && eligible.length >= 3) {
      const xs = eligible.map((r) => ctx.axisValue(r, ctx.axes.x)),
        ys = eligible.map((r) => ctx.axisValue(r, ctx.axes.y)),
        mx = ctx.d3.mean(xs),
        my = ctx.d3.mean(ys),
        xx = ctx.d3.sum(xs, (v) => (v - mx) ** 2),
        yy = ctx.d3.sum(ys, (v) => (v - my) ** 2),
        xy = ctx.d3.sum(xs, (v, i) => (v - mx) * (ys[i] - my));
      if (xx > 0 && yy > 0) {
        const { slope, intercept, r2 } = ctx.metrics.ordinaryLeastSquares(
            xs.map((v, i) => [v, ys[i]]),
          ),
          points = ctx.d3
            .range(101)
            .map((i) => {
              const value = x.invert(left + ((right - left) * i) / 100);
              return { x: value, y: intercept + slope * value };
            })
            .filter((d) => settings.yScale !== "log" || d.y > 0);
        plot
          .append("path")
          .attr("class", "regression-line")
          .attr("data-slope", slope)
          .attr("data-intercept", intercept)
          .attr("data-r2", r2)
          .attr("data-count", eligible.length)
          .attr(
            "d",
            ctx.d3
              .line()
              .x((d) => x(d.x))
              .y((d) => y(d.y))(points),
          )
          .attr("fill", "none")
          .attr("stroke", "#172331")
          .attr("stroke-width", 2)
          .attr("stroke-dasharray", "7 3");
        svg
          .append("text")
          .attr("class", "scatter-label")
          .attr("x", right)
          .attr("y", top - 26)
          .attr("text-anchor", "end")
          .text(
            "地區等權 OLS · n=" +
              eligible.length +
              " · R²=" +
              r2.toFixed(3) +
              " · 非因果",
          );
      }
    }
    const nodes = visible.map((r) => ({
        r,
        key: ctx.keyOf(r),
        x: x(ctx.axisValue(r, ctx.axes.x)),
        y: y(ctx.axisValue(r, ctx.axes.y)),
      })),
      dots = plot
        .selectAll(".scatter-dot")
        .data(nodes, (d) => d.key)
        .join(enter => enter.append("circle").attr("cx", d => d.x).attr("cy", d => d.y))
        .attr("class", "scatter-dot")
        .classed("mark-selected", (d) => d.key === ctx.state.key)
        .attr("r", (d) => (ctx.axes.size === "fixed" ? 5 : radius(d.r.total)))
        .attr("fill", (d) =>
          settings.neutral
            ? d.key === ctx.state.key
              ? "#172331"
              : "#a1afb9"
            : ctx.axes.color === "county"
              ? palette(d.r.county)
              : ctx.color(d.r.candidates[0].party),
        )
        .attr("fill-opacity", 0.64)
        .attr("stroke", (d) => (d.key === ctx.state.key ? "#172331" : "none"));
    const moved = dots.filter(function(d) {
      // SVGAnimatedLength exposes float32 coordinates. Sub-pixel rounding
      // on a click must not restart every point and re-fade both axes.
      return Math.abs(this.cx.baseVal.value-d.x)>.01 || Math.abs(this.cy.baseVal.value-d.y)>.01;
    });
    if (!publication && savedDots.length && !moved.empty() && motionDuration()) {
      plot.attr("data-moving","");
      moved.interrupt("coordinates").transition("coordinates").duration(375)
        .ease(ctx.d3.easeCubicOut).attr("cx", d => d.x).attr("cy", d => d.y)
        .end().catch(()=>{}).finally(()=>plot.attr("data-moving",null));
      for (const axis of svg.selectAll(".scatter-axis,.scatter-label").nodes())
        animateMotion(axis, "axis", [{opacity:.25},{opacity:1}], "data");
    } else dots.attr("cx", d => d.x).attr("cy", d => d.y);
    if (!publication) { ctx.wireChart(dots); bindPointPicker(ctx, dots); }
    else dots.attr("data-region-key", (d) => d.key);
    if (!publication) {
      const field=ctx.axes.y, best=ctx.d3.greatest(visible,r=>ctx.axisValue(r,field));
      const label={turnout:"投票率",share:ctx.state.candidate+" 得票率",votes:"有效票",margin:"前兩名差距"}[field];
      const value=best && ctx.axisValue(best,field);
      ctx.statFinding=best ? {region:best,text:"縱軸最高　"+ctx.areaName(best,true)+"　"+label+" "+
        (field==="votes"?ctx.fmt(value)+" 票":field==="margin"?value.toFixed(2)+" 個百分點":ctx.pct(value))} : null;
    }
    if(cw>700 && nodes.length>8){
      marginalCounts(svg,nodes,{left,right,bottom,top},ctx.d3);
    }
    if (!publication) {
      const format = (r,axis) => {
        const field=ctx.axes[axis], v=ctx.axisValue(r,field);
        return field==="votes" ? ctx.fmt(v) : field==="margin" ? v.toFixed(2) : ctx.pct(v);
      };
      coordinateReadout(svg,dots,ctx.state.key,{left,bottom,right,top},
        d=>[d.x,d.y],d=>[format(d.r,"x"),format(d.r,"y")]);
    }
    if (nodes.length) {
      const selected = nodes.find((d) => d.key === ctx.state.key),
        largest = settings.labels
          ? nodes
              .slice()
              .sort((a, b) => b.r.total - a.r.total)
              .slice(0, 5)
          : [ctx.d3.greatest(nodes,d=>d.x), ctx.d3.least(nodes,d=>d.y), ctx.d3.least(nodes,d=>d.x)],
        labels = [
          ...new Map(
            [selected, ...largest].filter(Boolean).map((d) => [d.key, d]),
          ).values(),
        ];
      ctx.drawCallouts(
        svg,
        labels.map((d) => ({ ...d, label: ctx.areaName(d.r, true) })),
        { left: left + 5, top: top + 5, right: right - 5, bottom: bottom - 5,
          obstacles:nodes.map(d=>({x:d.x-4,y:d.y-4,w:8,h:8})) },
        "scatter-value-callouts",
      );
    }
    if (settings.brush && !publication) {
      const brush = ctx.d3
        .brush()
        .extent([
          [left, top],
          [right, bottom],
        ])
        .on("end", (ev) => {
          if (!ev.sourceEvent || !ev.selection) return;
          const [[x0, y0], [x1, y1]] = ev.selection;
          const keys = nodes
            .filter((d) => d.x >= x0 && d.x <= x1 && d.y >= y0 && d.y <= y1)
            .map((d) => d.key);
          if (!keys.length) {
            ctx.toast("框內沒有地區，請重新框選");
            svg.select(".scatter-brush").call(brush.move,null);
            return;
          }
          settings.brush = false;
          ctx.selectSubrange(keys);
          ctx.toast(keys.length + " 個地區已框選");
        });
      svg.append("g").attr("class", "scatter-brush").call(brush);
    }
    const colorEntries = settings.neutral
        ? [
            { name: "其他地區", fill: "#a1afb9" },
            { name: "目前選取", fill: "#172331" },
          ]
        : ctx.axes.color === "county"
          ? [...new Set(rs.map((r) => r.county))].map((c) => ({
              name: ctx.data.counties[c],
              fill: palette(c),
            }))
          : [...new Set(rs.map((r) => r.candidates[0].party))].map((p) => ({
              name: p,
              fill: ctx.color(p),
            })),
      colorLegend =
        '<div class="legend-parties">' +
        colorEntries
          .map(
            (c) =>
              '<span><i style="background:' +
              c.fill +
              '"></i>' +
              (ctx.axes.color === "party" && !settings.neutral ? partyIcon(c.name, ctx.state.e) : "") + ctx.esc(c.name) +
              "</span>",
          )
          .join("") +
        "</div>",
      colorKey =
        colorEntries.length > (ctx.dualMode && cw < 550 ? 4 : 6)
          ? '<details class="legend-color-details"><summary>' +
            (ctx.axes.color === "county" ? "縣市" : "政黨") + '色彩圖例 ↗</summary>' +
            colorLegend +
            "</details>"
          : colorLegend;
    if (!publication) {
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.labels[ctx.axes.x] +
        " × " +
        ctx.labels[ctx.axes.y] +
        "</div>" +
        colorKey +
        '<div class="legend-foot">顯示 ' +
        visible.length +
        "／" +
        rs.length +
        " 地區；大小：" +
        (ctx.axes.size === "fixed" ? "每點相同" : "面積正比有效票") +
        "；顏色：" +
        (settings.neutral
          ? "中性／選取強調"
          : ctx.axes.color === "county"
            ? "縣市"
            : "第一名政黨") +
        "。" +
        (settings.trend
          ? "趨勢採地區等權最小平方法，表示關聯，不代表個人行為或因果。"
          : "") +
        "</div>";
      ctx.$("#view-description").textContent =
        "顯示 " +
        visible.length +
        "／" +
        rs.length +
        " 地區 · " +
        (settings.trend
          ? "地區等權線性關聯，不代表因果"
          : "範圍／尺度／參考線可調整");
    }
    return { visible: visible.length, total: rs.length };
  }
}
