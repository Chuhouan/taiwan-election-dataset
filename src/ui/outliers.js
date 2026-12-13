import { findOutliers } from "../data/outliers.js";
export function installOutliers(ctx) {
  ctx.$("[data-research-questions]").insertAdjacentHTML("beforeend", '<button id="outliers-open">尋找極端地區</button>');
  document.body.insertAdjacentHTML("beforeend", '<dialog id="outliers-dialog" class="saved-views-dialog"><header class="filter-title"><h2>離群地區探索</h2><button id="outliers-close" aria-label="關閉離群探索">×</button></header><p>依目前分析集合的地區等權分布找出極端值。離群只描述數值位置，不表示錯誤、舞弊或個別選民行為。</p><div class="outlier-tools"><label>指標<select id="outlier-metric"><option value="share">候選人得票率</option><option value="margin">領先差距</option><option value="turnout">投票率</option></select></label><label>候選人<select id="outlier-candidate"><option>賴清德</option><option>侯友宜</option><option>柯文哲</option></select></label><label>方法<select id="outlier-method"><option value="iqr">四分位距 IQR · 1.5 倍</option><option value="z">Z 分數 · 3 個樣本標準差</option></select></label></div><p id="outlier-summary"></p><table class="analysis-table"><thead><tr><th>地區</th><th>數值</th><th>分布位置</th><th>Z 分數</th></tr></thead><tbody id="outlier-rows"></tbody></table></dialog>');
  function render() {
    const metric = ctx.$("#outlier-metric").value, candidate = ctx.$("#outlier-candidate").value,
      read = (r) => metric === "share" ? ctx.shareOf(r, candidate) : metric === "margin" ? ctx.marginOf(r) : ctx.turnoutOf(r),
      rows = ctx.scoped().map((r) => ({ key: ctx.keyOf(r), value: read(r), name: ctx.areaName(r, true) })),
      method = ctx.$("#outlier-method"),
      result = findOutliers(rows, method.value),
      unit = metric === "margin" ? " 個百分點" : "%";
    ctx.$("#outlier-candidate").disabled = metric !== "share";
    const status = result.n < 4 ? "少於 4 個有效地區，不判定離群。" : result.rows.length
      ? `${result.rows.length} 個地區超出門檻。` : "沒有地區超出目前門檻。";
    ctx.$("#outlier-summary").textContent =
      `分析範圍：${rows.length} 地區 · 有效 ${result.n} · 排除 ${rows.length - result.n} · ${method.selectedOptions[0].textContent}。` + status +
      (result.n < 4 ? "" : `下界 ${result.lower.toFixed(2)}${unit}／上界 ${result.upper.toFixed(2)}${unit}。`);
    if (ctx.showStudyPage) drawDistribution(ctx,rows,result,unit);
    const host = ctx.$("#outlier-rows"); host.replaceChildren();
    for (const row of result.rows) {
      const tr = document.createElement("tr"), td = document.createElement("td"), button = document.createElement("button");
      button.textContent = row.name; button.onclick = () => { ctx.selectRegion(row.key); ctx.$("#outliers-dialog").close(); };
      td.append(button); tr.append(td);
      for (const value of [row.value.toFixed(2) + unit, row.direction, row.z.toFixed(2)]) { const cell = document.createElement("td"); cell.textContent = value; tr.append(cell); }
      host.append(tr);
    }
  }
  ctx.$("#outliers-open").onclick = () => {
    const leg = !ctx.hasSharedBallot();
    const menu=ctx.$("#outlier-candidate");
    menu.replaceChildren(...ctx.ballotNames().map(name=>new Option(name,name)));
    const metric=ctx.$("#outlier-metric");
    const turnout=metric.querySelector('[value="turnout"]');
    if (turnout) turnout.disabled=!ctx.canUseMetric("turnout");
    if (turnout?.disabled && metric.value==="turnout") metric.value="margin";
    ctx.$('#outlier-metric option[value="share"]').disabled = leg;
    if (leg && ctx.$("#outlier-metric").value === "share") ctx.$("#outlier-metric").value = "margin";
    ctx.$("#outlier-candidate").closest("label").hidden = leg;
    ctx.$("#outlier-candidate").value = ctx.state.candidate;
    if (ctx.showStudyPage) ctx.showStudyPage("outliers");
    else ctx.$("#outliers-dialog").showModal();
    render();
  };
  for (const id of ["outlier-metric", "outlier-candidate", "outlier-method"]) ctx.$("#" + id).onchange = render;
  ctx.$("#outliers-close").onclick = () => ctx.$("#outliers-dialog").close();
}

function drawDistribution(ctx, rows, result, unit) {
  const { d3 } = ctx;
  const values=rows.filter(d=>Number.isFinite(d.value)).sort((a,b)=>a.value-b.value);
  const host=ctx.$("#outliers-dialog");
  const bounds=host.querySelector("#outlier-summary");
  if (!host.querySelector(".outlier-distribution")) bounds.insertAdjacentHTML("beforebegin",
    '<svg class="outlier-distribution" role="img" aria-label="地區分布，強調超過門檻的地區"></svg>');
  const svg=d3.select(host).select(".outlier-distribution");
  svg.selectAll("*").remove();
  host.querySelector("table").hidden=!result.rows.length;
  svg.style("display",values.length?"block":"none");
  if (!values.length) return;
  const width=Math.max(850,Math.round(svg.node().getBoundingClientRect().width));
  const left=48, right=width-48, mid=128;
  const [lo,hi]=d3.extent(values,r=>r.value);
  const pad=Math.max((hi-lo)*.07,1);
  const x=d3.scaleLinear().domain([Math.max(0,lo-pad),Math.min(100,hi+pad)]).nice().range([left,right]);
  svg.attr("viewBox","0 0 "+width+" 256");
  const unitShort=unit==="%"?"%":" pp";
  const lower=result.lower, upper=result.upper;
  const extreme=d=>lower!=null && (d.value<lower || d.value>upper);
  if(lower!=null) {
    const a=Math.max(left,x(lower)), b=Math.min(right,x(upper));
    svg.append("rect").attr("class","outlier-interval").attr("x",a).attr("y",48)
      .attr("width",Math.max(0,b-a)).attr("height",164).attr("fill","var(--ink)").attr("opacity",.035);
    for(const pos of [lower,upper]) {
      const v=x(pos);
      if(v<=left||v>=right)continue;
      svg.append("path").attr("d","M"+v+",48V212").attr("stroke","var(--muted)").attr("stroke-dasharray","3 4");
    }
  }
  const axis=svg.append("g").attr("class","outlier-axis").attr("transform","translate(0,212)")
    .call(d3.axisBottom(x).ticks(10).tickSize(5).tickPadding(9).tickFormat(d=>d+unitShort));
  axis.select(".domain").remove();
  const median=d3.median(values,d=>d.value), center=x(median);
  svg.append("path").attr("d","M"+center+",48V212").attr("stroke","var(--ink)").attr("opacity",.5);
  const labels=[];
  const label=(at,anchor,text,color)=>{
    const node=svg.append("text").attr("x",at).attr("y",29).attr("text-anchor",anchor)
      .attr("fill",color).text(text);
    const box=node.node().getBBox();
    if(labels.some(b=>b.x+b.width+16>box.x && box.x+box.width+16>b.x))node.remove();
    else labels.push(box);
  };
  label(Math.max(left+45,Math.min(right-45,center)),"middle","中位數　"+median.toFixed(2)+unitShort,"var(--ink)");
  for(const [row,at,side] of [[values[0],left,"start"],[values.at(-1),right,"end"]])
    label(at,side,row.name+"　"+row.value.toFixed(2)+unitShort,extreme(row)?"var(--accent)":"var(--ink-2)");
  // Horizontal position is never binned. Try the largest non-overlapping dot size.
  const pack=gap=>{
    const active=[], dots=[];
    for(const row of values) {
      const cx=x(row.value);
      while(active.length && cx-active[0].cx>=gap) active.shift();
      let dy=0;
      for(let i=0;i<=active.length;i++) {
        dy=gap*Math.ceil(i/2)*(i%2?1:-1);
        if(!active.some(p=>Math.abs(p.dy-dy)<gap-.001)) break;
      }
      if(Math.abs(dy)>75) return null;
      const dot={row,cx,dy};
      active.push(dot);
      dots.push(dot);
    }
    return dots;
  };
  let gap=12,dots;
  while(!(dots=pack(gap))) gap*=.9;
  svg.selectAll(".outlier-mark").data(dots).join("circle")
    .attr("class","outlier-mark").attr("cx",d=>d.cx).attr("cy",d=>mid+d.dy)
    .attr("r",gap*.44).attr("data-key",d=>d.row.key)
    .attr("fill",d=>extreme(d.row)?"var(--accent)":"var(--ink-2)")
    .attr("opacity",d=>extreme(d.row)?1:.57)
    .on("click",(_,d)=>{ctx.selectRegion(d.row.key);host.close()})
    .append("title").text(d=>d.row.name+"　"+d.row.value.toFixed(2)+unit+(extreme(d.row)?"　超出門檻":""));
}
