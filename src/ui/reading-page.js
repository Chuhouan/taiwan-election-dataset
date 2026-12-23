import { partyIcon } from "./party-emblems.js";
import { interiorThresholds } from "../data/distributions.js";

export function installReadingPage(ctx) {
  const esc = ctx.esc;
  const silhouettes = new WeakMap();
  function countyShape(code) {
    const feature=ctx.counties.find(f=>f.properties.COUNTYCODE===code);
    if (!feature) return "";
    if(!silhouettes.has(feature)) {
      const projection=ctx.d3.geoMercator().fitExtent([[1,1],[41,41]],feature);
      silhouettes.set(feature,ctx.d3.geoPath(projection)(feature) || "");
    }
    return '<svg class="county-signet" viewBox="0 0 42 42" aria-hidden="true"><path d="'+silhouettes.get(feature)+'"/></svg>';
  }
  function closeRace(row) {
    const name=ctx.areaName(row,true), gap=ctx.marginOf(row), [a,b]=row.candidates;
    const strip=[a,b].filter(Boolean).map(c=>
      '<i style="width:'+c.votes/row.total*100+'%;background:'+ctx.color(c.party)+'"></i>').join("");
    return '<button data-reading-region="'+ctx.keyOf(row)+'" title="查看'+esc(name)+'結果">'+
      '<span>'+esc(name)+'</span><b>'+gap.toFixed(2)+'<small> 個百分點</small></b>'+
      '<span class="race-pair" aria-hidden="true">'+strip+'</span>'+
      '<small>相差 '+ctx.fmt(a.votes-(b?.votes||0))+' 票</small></button>';
  }
  const main = ctx.$(".analysis-layout");
  main.id = "exploration";
  main.insertAdjacentHTML("beforebegin", `<section class="analysis-state" aria-label="分析狀態">
    <div class="analysis-state-line">
      <div class="analysis-state-summary"></div>
      <div class="analysis-state-tools">

        <details class="chapter-menu"><summary>頁面章節</summary>
          <nav class="reading-nav" aria-label="頁面章節"><button data-section="exploration">01 地圖探索</button><button data-section="region-results">02 結果比較</button><button data-section="competition-section">03 競爭分布</button><button data-section="region-directory">04 地區索引</button></nav>
        </details>
      </div>
    </div>
  </section>`);
  ctx.$(".analysis-state-summary").append(ctx.$("#scope-summary"), ctx.$("#selection-bar"));
  ctx.$(".analysis-state").append(ctx.$("#ab-strip"));
  const inspector = document.createElement("div");
  inspector.id = "inspection-status-slot";
  const desktop = matchMedia("(min-width:1024px)");
  function dockInspection() {
    if (desktop.matches) ctx.$(".analysis-state-tools").before(inspector);
    else main.before(inspector);
  }
  dockInspection();
  desktop.addEventListener("change", dockInspection);
  ctx.presentAnalysisState = () => {
    const state = ctx.$(".analysis-state");
    if (desktop.matches && ctx.state.chart === "map" && !ctx.dualMode) {
      if (main.nextElementSibling !== state) main.after(state);
    } else if (state.nextElementSibling !== main) main.before(state);
    const pin = ctx.$("#scope-summary .scope-pin");
    inspector.replaceChildren(...(pin ? [pin] : []));
    inspector.hidden = !pin;
  };
  main.insertAdjacentHTML("afterend", `<div class="reading-page"><section id="region-results" class="reading-section"><header><span class="section-number">02 / RESULTS</span><div><h2 id="reading-result-title">結果比較</h2><p id="reading-result-note"></p></div></header><div id="reading-results"></div></section><section id="competition-section" class="reading-section"><header><span class="section-number">03 / COMPETITION</span><div><h2>勝負之間，差了多少？</h2><p id="reading-distribution-note"></p></div><div class="reading-modes"><button data-reading-metric="margin" class="active">領先百分點</button><button data-reading-metric="votes">領先票數</button><button data-reading-metric="share">第一名得票率</button></div></header><div id="reading-distribution-legend" class="reading-parties"></div><div id="reading-distribution"></div><p class="reading-method">每一柱為同一區間的地區數，依地區第一名政黨堆疊；地區等權，並非選票規模。點選區間只固定讀數，不改變分析範圍。</p><div id="reading-close-races"></div></section><section id="region-directory" class="reading-section"><header><span class="section-number">04 / REGIONS</span><div><h2>從一個地方開始</h2><p>選取縣市，查看轄內結果。圖形依各縣市輪廓繪製，比例各異。</p></div></header><div id="reading-counties"></div></section><footer class="reading-source">資料：中央選舉委員會 · <span id="source-election"></span>。比率依原始票數計算，地區統計不推論個別選民行為。<button id="reading-methods">資料與方法 ↗</button></footer></div>`);
  // Below the plot, keep one small reading index in reach, including the return path.
  const chapters = document.createElement("nav");
  chapters.className = "chapter-rail";
  chapters.setAttribute("aria-label","結果與地區導覽");
  const sections = [...ctx.$$(".reading-section")];
  const buttons = sections.map(section => {
    const source = ctx.$('[data-section="'+section.id+'"]');
    const link = document.createElement("button");
    link.textContent=source.textContent;
    link.onclick=()=>source.click();
    chapters.append(link);
    return link;
  });
  const back = document.createElement("button");
  back.className = "chapter-back";
  back.textContent = "返回圖表 ↑";
  const scrollMode = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  back.onclick = () => window.scrollTo({top:0,behavior:scrollMode()});
  chapters.append(back);
  ctx.$(".reading-page").prepend(chapters);
  let frame = 0;
  function indicateSection() {
    frame = 0;
    const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight-2;
    const active = bottom ? buttons.length-1 : Math.max(0,sections.findLastIndex(el=>el.getBoundingClientRect().top < innerHeight*.32));
    for (const [i,b] of buttons.entries()) b.classList.toggle("current",i===active);
  }
  window.addEventListener("scroll",()=>{
    if (!frame) frame = requestAnimationFrame(indicateSection);
  },{passive:true});
  if (window.scrollY) frame = requestAnimationFrame(indicateSection);
  else buttons[0]?.classList.add("current");
  let metric = "margin";
  for (const button of ctx.$$("[data-section]")) button.onclick = () => {
    if (ctx.atlasDesktop?.matches) return ctx.setAtlasView(button.dataset.section==="exploration" ? "plot" : "compare");
    render();
    ctx.$(".chapter-menu").open = false;
    if (button.dataset.section === "exploration") back.click();
    else ctx.$("#" + button.dataset.section).scrollIntoView({ behavior: scrollMode(), block: "start" });
  };
  document.addEventListener("pointerdown", (event) => {
    const menu = ctx.$(".chapter-menu");
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  ctx.$('#reading-methods').onclick = () => ctx.$('#methods-open').click();
  for (const b of ctx.$$('[data-reading-metric]')) b.onclick = () => { metric=b.dataset.readingMetric; render(); };
  // Allow the primary chart to paint before building the offscreen directory.
  // Navigation and subsequent changes use the latest state, even during first paint.
  let initialReading;
  ctx.presentReadingPage = () => {
    clearTimeout(initialReading);
    if (ctx.atlasDesktop?.matches) return;
    if (!window.scrollY && document.documentElement.dataset.page === "explore")
      initialReading = setTimeout(render, 60);
    else render();
  };
  let lastReading;
  function render() {
    if (!ctx.data) return;
    const rs=ctx.scoped(), selected=ctx.state.key && ctx.records[ctx.state.key], national=ctx.records['00000/000'];
    // Layout, zoom, chart changes and hover never change the evidence below the fold.
    const signature=[metric,ctx.state.e,ctx.state.county,ctx.state.level,ctx.state.key,
      ctx.filterActive,ctx.state.brushed.length,rs.map(ctx.keyOf).join(",")].join("|");
    if (signature===lastReading) return;
    lastReading=signature;
    const r=selected || ((ctx.filterActive || ctx.state.brushed.length) && !rs.length ? null : ctx.aggregateCurrentSelection?.() || (ctx.state.county ? ctx.records[ctx.state.county+'/000'] : national));
    const area = ctx.state.county ? ctx.data.counties[ctx.state.county] : "全臺";
    const title = selected ? ctx.areaName(selected, true) :
      ctx.filterActive || ctx.state.brushed.length ? area + "目前分析範圍" : area;
    const local=ctx.state.e.startsWith("mayor_"), party=ctx.partyBallot();
    const cfg=ctx.CFG[ctx.state.e];
    ctx.$('#source-election').textContent=cfg.year+" "+cfg.title;
    ctx.$('#reading-result-title').textContent=title+' · '+(cfg.catalog ? cfg.title : ctx.isLeg()?'區域立委結果':local?'縣市長選舉結果':party?'立委政黨票':'總統選舉結果');
    const hasBenchmark = ctx.hasSharedBallot() && r && r !== national;
    ctx.$('#reading-result-note').textContent = ctx.isLeg() && !selected
      ? "區域選區按當選席次統計；各選區候選人分開計票。"
      : hasBenchmark
        ? "實線：目前結果 · 細線：全國。差值以同一"+(party?"政黨":"候選人")+"的得票率相減。"
        : "得票率以"+(party?"政黨":"候選人")+"票數除以有效票。";
    if (local && !selected && !ctx.state.county) {
      const list=Object.values(ctx.records).filter(row=>ctx.valid(row)&&row.town==="000");
      ctx.$("#reading-result-note").textContent="分縣市列出當選人與當地得票率，已收錄 "+list.length+" 個縣市。"+(ctx.state.e==="mayor_2022"?"嘉義市採 12 月 18 日重行結果。":"");
      ctx.$("#reading-results").innerHTML='<div class="mayor-list">'+list.map(c=>{
        const a=c.candidates[0];
        return '<button data-reading-region="'+ctx.keyOf(c)+'"><b>'+esc(ctx.areaName(c))+'</b><span>'+partyIcon(a.party, ctx.state.e)+esc(a.name)+' · '+esc(a.party)+'</span><strong>'+ctx.pct(a.votes/c.total*100)+'</strong></button>';
      }).join("")+'</div>';
    } else if (ctx.isLeg()&&!selected) {
      const parties=ctx.d3.rollups(rs,v=>v.length,d=>d.candidates[0].party).sort((a,b)=>b[1]-a[1]);
      ctx.$('#reading-results').innerHTML=parties.map(([p,n])=>`<div class="reading-result-row"><div><b>${partyIcon(p, ctx.state.e)}${esc(p)}</b><small>區域選區當選席次</small></div><div class="reading-track"><i style="width:${rs.length?n/rs.length*100:0}%;background:${ctx.color(p)}"></i></div><strong>${n}<small>席 / ${rs.length}</small></strong></div>`).join('');
    } else ctx.$('#reading-results').innerHTML=(r?.candidates||[]).map(c=>{
      const share = r.catalogContest ? c.share : c.votes / r.total * 100;
      const nationalCandidate = hasBenchmark ? national.candidates.find((entry) => entry.name === c.name) : null;
      const base = nationalCandidate ? 100 * nationalCandidate.votes / national.total : null;
      const comparison = base === null ? "" : `<small class="reading-benchmark">全國 ${ctx.pct(base)} · ${ctx.sign(share - base)} 個百分點</small>`;
      return `<div class="reading-result-row"><div><b>${partyIcon(c.party, ctx.state.e)}${esc(c.name)}</b>${c.name===c.party?"":"<small>"+esc(c.party)+"</small>"}</div><div class="reading-track"><i style="width:${share}%;background:${ctx.color(c.party)}"></i>${base===null?'':`<em style="left:${base}%" title="全國 ${ctx.pct(base)}"></em>`}</div><strong>${ctx.pct(share)}<small>${c.votes == null ? "—" : ctx.fmt(c.votes) + " 票"}</small>${comparison}</strong></div>`;
    }).join('') || '<p>目前範圍沒有可用結果。</p>';
    if(party)ctx.$("#reading-result-note").textContent=hasBenchmark?"同一政黨的本地得票率與全國基準（細線）":"各政黨票數占全國有效政黨票的比率";
    const rows = ctx.$$("#reading-results .reading-result-row");
    if (rows.length) {
      const axis = document.createElement("div");
      axis.className = "reading-scale";
      axis.setAttribute("aria-hidden","true");
      for (const tick of [0,25,50,75,100]) {
        const label = document.createElement("span");
        label.textContent = tick+"%";
        axis.append(label);
      }
      ctx.$("#reading-results").prepend(axis);
    }
    ctx.$('#reading-distribution-note').textContent = "目前分析範圍 · " + rs.length + (ctx.isLeg() ? " 個選區" : " 個地區");
    const legend = ctx.$("#reading-distribution-legend");
    const parties = [...new Set(rs.map(d=>d.candidates[0].party))];
    legend.replaceChildren();
    const series = parties.map(party => {
      const chip = document.createElement("span"), n = document.createElement("b");
      const swatch = document.createElement("i");
      swatch.style.background = ctx.color(party);
      chip.append(swatch);
      chip.insertAdjacentHTML("beforeend", partyIcon(party, ctx.state.e));
      chip.append(party,n);
      legend.append(chip);
      return {party,n};
    });
    const interval = document.createElement("button");
    interval.type = "button";
    interval.className = "competition-range";
    legend.append(interval);
    const val=d=>metric==='votes'?d.candidates[0].votes-(d.candidates[1]?.votes||0):metric==='share'?d.candidates[0].votes/d.total*100:ctx.marginOf(d);
    const max=metric==='share'?100:Math.max(metric==='votes'?10:5,ctx.d3.max(rs,val)||0);
    const x=ctx.d3.scaleLinear().domain([0,max]).nice().range([56,1100]);
    const bins=ctx.d3.bin().value(val).domain(x.domain()).thresholds(interiorThresholds(x.domain(), x.ticks(20)))(rs);
    const peak=ctx.d3.max(bins,b=>b.length)||1;
    const y=ctx.d3.scaleLinear().domain([0,peak]).nice().range([270,44]);
    const svg=ctx.d3.create('svg').attr('viewBox','0 0 1140 320').attr('role','img').attr('aria-label',metric==='votes'?'地區領先票數分布':metric==='share'?'第一名得票率分布':'地區領先百分點分布');
    svg.append('g').attr('class','reading-grid').attr('transform','translate(56,0)').call(ctx.d3.axisLeft(y).ticks(Math.min(peak,4)).tickSize(-1044).tickPadding(8));
    svg.attr('data-count', rs.length);
    for(const bin of bins){ let count=0; for(const [party,n] of ctx.d3.rollups(bin,v=>v.length,d=>d.candidates[0].party).sort(([a],[b])=>a.localeCompare(b,'zh-Hant'))){
      const closed = bin.x1 === x.domain()[1];
      svg.append('rect').attr('class','competition-bin').attr('data-count',n).attr('data-lo',bin.x0).attr('data-hi',bin.x1).attr('x',x(bin.x0)+Math.min(3,(x(bin.x1)-x(bin.x0))*.08)).attr('y',y(count+n)).attr('width',Math.max((x(bin.x1)-x(bin.x0))*.84,x(bin.x1)-x(bin.x0)-6)).attr('height',y(count)-y(count+n)).attr('fill',ctx.color(party)).attr('opacity',.85).append('title').text(`${bin.x0.toLocaleString()} ≤ 數值 ${closed?'≤':'<'} ${bin.x1.toLocaleString()} ${metric==='votes'?'票':metric==='share'?'%':'個百分點'} · ${party} ${n} 個地區`);count+=n;
    }}
    const totals=svg.append("g").attr("class","competition-totals").attr("pointer-events","none");
    for (const b of bins.filter(b=>b.length)) {
      totals.append("text").attr("x",x((b.x0+b.x1)/2)).attr("y",y(b.length)-10)
        .attr("text-anchor","middle").classed("peak",b.length===peak).text(b.length);
    }
    svg.append('g').attr('transform','translate(0,270)').call(ctx.d3.axisBottom(x).ticks(8).tickFormat(d=>metric==='votes'?ctx.d3.format('~s')(d):d));
    svg.append('text').attr('x',56).attr('y',14).text('地區數');
    svg.append('text').attr('x',1100).attr('y',311).attr('text-anchor','end').text(
      metric === "votes" ? "前兩名差距（票）" : metric === "share" ? "第一名得票率（%）" : "前兩名差距（百分點）",
    );
    // A full-height hit area makes a one-district column as easy to inspect as the peak.
    const bars = [...svg.node().querySelectorAll(".competition-bin")];
    const counts = sample => {
      const result = new Map();
      for (const r of sample) {
        const party = r.candidates[0].party;
        result.set(party,(result.get(party)||0)+1);
      }
      return result;
    };
    const totalsByParty = new Map([null,...bins].map(b=>[b,counts(b || rs)]));
    const unit = metric==="votes" ? " 票" : metric==="share" ? "%" : " 個百分點";
    const range = b=>ctx.fmt(b.x0)+" 至 "+(b===bins.at(-1)?"":"未滿 ")+ctx.fmt(b.x1)+unit;
    let pin = null;
    function inspect(bin) {
      const parts = totalsByParty.get(bin);
      for (const {party,n} of series) n.textContent = parts.get(party)||0;
      for (const bar of bars) bar.classList.toggle("outside",!!bin && +bar.dataset.lo !== bin.x0);
      interval.disabled = !pin;
      interval.textContent = bin ? range(bin)+"　·　"+bin.length+" 地區"+(pin===bin?"　×":"") : "移到柱上查看組成 · 點選固定";
      interval.title = pin ? "清除固定區間" : "";
    }
    interval.onclick = () => { pin = null; inspect(null); };
    inspect(null);
    svg.append("g").attr("class","competition-ranges").selectAll("rect").data(bins).join("rect")
      .attr("x",b=>x(b.x0)).attr("width",b=>x(b.x1)-x(b.x0))
      .attr("y",20).attr("height",250).attr("fill","transparent")
      .on("pointerenter",(_,b)=>inspect(b))
      .on("click",(_,b)=>{pin=pin===b?null:b;inspect(pin);});
    svg.on("pointerleave",()=>inspect(pin));
    ctx.$('#reading-distribution').replaceChildren(svg.node());
    if (innerWidth >= 1024) {
      ctx.$("#competition-section h2").textContent = {share:"第一名得票率分布",votes:"領先票數分布",margin:"領先差距分布"}[metric];
      ctx.$("#region-directory h2").textContent = "縣市索引";
      ctx.$("#region-directory header p").textContent = ctx.isLeg() ? "選取縣市切換選區範圍。各縣市輪廓比例不同。" : "點選縣市查看結果。各縣市輪廓比例不同。";
    } else ctx.$("#competition-section h2").textContent=metric==="share"?"各地第一名拿到多少選票？":metric==="votes"?"勝負之間，差了幾票？":"勝負之間，差了多少？";
    for(const b of ctx.$$('[data-reading-metric]')) b.classList.toggle('active',b.dataset.readingMetric===metric);
    ctx.$('#reading-close-races').innerHTML=`<div class="reading-race-heading"><h3>競爭最接近的地區</h3><button id="reading-rank-open" type="button">查看完整排名 ↗</button></div><div class="reading-races">`+rs.filter(r=>Number.isFinite(ctx.marginOf(r))).sort((a,b)=>ctx.marginOf(a)-ctx.marginOf(b)).slice(0,6).map(closeRace).join('')+'</div>';
    ctx.$("#reading-close-races").hidden=!rs.some(r=>Number.isFinite(ctx.marginOf(r)));
    ctx.$("#reading-rank-open").onclick = () => {
      ctx.state.sort = "margin";
      if (!document.body.classList.contains("list-open")) ctx.$("#list-toggle").click();
      ctx.updateUI();
      back.click();
    };
    ctx.$('#reading-counties').innerHTML=ctx.COUNTY_ORDER.map(code=>[code,ctx.data.counties[code]]).filter(([code])=>ctx.isLeg()||ctx.valid(ctx.records[code+"/000"])).map(([code,name])=>`<button data-reading-county="${code}">${countyShape(code)}<span>${esc(name)}</span><span>↗</span></button>`).join('');
    for(const b of ctx.$$('[data-reading-region]')) b.onclick=()=>{ctx.selectRegion(b.dataset.readingRegion,false);ctx.$('#region-results').scrollIntoView({behavior:scrollMode()});};
    for(const b of ctx.$$('[data-reading-county]')) b.onclick=()=>{
      const code=b.dataset.readingCounty;
      if(ctx.isLeg()){ctx.state.county=code;ctx.state.key='';ctx.updateUI();}
      else if(innerWidth >= 1024) ctx.selectRegion(code+"/000");
      else ctx.useCountyScope(code);
      back.click();
    };
  }
}
