import { partyIcon } from "../ui/party-emblems.js";
import { motionDuration, animateMotion } from "../core/motion.js";
import { cumulativeRegions } from "../data/distributions.js";
/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    syncScatterSettings,
    axisValue,
    drawStatTemplate,
    prepareStatisticsControls,
    decorateSwarmStatistics,
    drawStatScatter,
    serializeStatisticsRoute,
    parseStatisticsRoute,
  });
  ctx.statsOther = "侯友宜";
  ctx.axes = { x: "turnout", y: "margin", size: "votes", color: "party" };
  ctx.labels = {
    turnout: "投票率（%）",
    margin: "前兩名差距（pp）",
    share: "候選人得票率（%）",
    votes: "有效票數",
  };
  ctx
    .$(".map-workspace")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="axes-control" class="axes-control" hidden><label>X軸<select id="axis-x"></select></label><label>Y軸<select id="axis-y"></select></label><label>點大小<select id="axis-size"><option value="votes">有效票（面積）</option><option value="fixed">固定大小</option></select></label><label>顏色<select id="axis-color"><option value="party">第一名政黨</option><option value="county">所屬縣市</option></select></label></div>',
    );
  for (const id of ["x", "y"]) {
    ctx.$("#axis-" + id).innerHTML = Object.entries(ctx.labels)
      .map(([v, l]) => '<option value="' + v + '">' + l + "</option>")
      .join("");
    ctx.$("#axis-" + id).value = ctx.axes[id];
  }
  for (const id of Object.keys(ctx.axes))
    ctx.$("#axis-" + id).onchange = (ev) => {
      ctx.axes[id] = ev.target.value;
      ctx.updateUI();
    };
  ctx
    .$("#axes-control")
    .insertAdjacentHTML(
      "beforeend",
      '<label id="axis-candidate-label" hidden>候選人<select id="axis-candidate"><option>賴清德</option><option>侯友宜</option><option>柯文哲</option></select></label>',
    );
  ctx.$("#axis-candidate").onchange = (ev) => {
    ctx.state.candidate = ev.target.value;
    ctx.updateUI();
  };
  ctx.scatterSettings = {
    xScale: "linear",
    yScale: "linear",
    xMin: "",
    xMax: "",
    yMin: "",
    yMax: "",
    quadrants: true,
    trend: false,
    labels: false,
    brush: false,
    neutral: false,
  };
  ctx
    .$("#axes-control")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="scatter-settings-open">座標與分析設定</button>',
    );
  document.body.insertAdjacentHTML(
    "beforeend",
    '<dialog id="scatter-settings-dialog" class="scatter-settings-dialog"><form id="scatter-settings-form"><div class="filter-title"><h2>散點圖設定</h2><button type="button" id="scatter-settings-close" aria-label="關閉散點設定">×</button></div><p>空白範圍採目前地區的資料範圍。對數軸只顯示正值，保留原始數值讀數。</p><div class="scatter-settings-grid">' +
      ["x", "y"]
        .map(
          (k) =>
            "<fieldset><legend>" +
            k.toUpperCase() +
            ' 軸</legend><label>尺度<select id="scatter-' +
            k +
            'Scale"><option value="linear">線性</option><option value="log">對數（10底）</option></select></label><label>最小值<input id="scatter-' +
            k +
            'Min" type="number" step="any" placeholder="自動"></label><label>最大值<input id="scatter-' +
            k +
            'Max" type="number" step="any" placeholder="自動"></label></fieldset>',
        )
        .join("") +
      '</div><div class="scatter-settings-checks">' +
      [
        ["quadrants", "兩軸中位數／四象限"],
        ["trend", "線性趨勢與 R²（地區等權）"],
        ["labels", "標示目前選取與五個最大地區"],
        ["brush", "開啟框選地區"],
        ["neutral", "中性色；只強調選取地區"],
      ]
        .map(
          ([k, label]) =>
            '<label><input type="checkbox" id="scatter-' +
            k +
            '">' +
            label +
            "</label>",
        )
        .join("") +
      '</div><p id="scatter-settings-error" role="alert"></p><div class="filter-actions"><button type="button" id="scatter-settings-reset">還原自動範圍</button><button type="submit">套用</button></div></form></dialog>',
  );
  function syncScatterSettings() {
    for (const [k, v] of Object.entries(ctx.scatterSettings)) {
      const el = ctx.$("#scatter-" + k);
      if (typeof v === "boolean") el.checked = v;
      else el.value = v;
    }
  }
  ctx.$("#scatter-settings-open").onclick = () => {
    ctx.syncScatterSettings();
    ctx.$("#scatter-settings-error").textContent = "";
    ctx.$("#scatter-settings-dialog").showModal();
  };
  ctx.$("#scatter-settings-close").onclick = () =>
    ctx.$("#scatter-settings-dialog").close();
  ctx.$("#scatter-settings-reset").onclick = () => {
    for (const k of ["xMin", "xMax", "yMin", "yMax"])
      ctx.$("#scatter-" + k).value = "";
    ctx.$("#scatter-xScale").value = "linear";
    ctx.$("#scatter-yScale").value = "linear";
  };
  ctx.$("#scatter-settings-form").onsubmit = (ev) => {
    ev.preventDefault();
    const next = {};
    for (const [k, v] of Object.entries(ctx.scatterSettings))
      next[k] =
        typeof v === "boolean"
          ? ctx.$("#scatter-" + k).checked
          : ctx.$("#scatter-" + k).value;
    for (const k of ["x", "y"]) {
      const lo = next[k + "Min"],
        hi = next[k + "Max"];
      if (lo !== "" && hi !== "" && Number(lo) >= Number(hi)) {
        ctx.$("#scatter-settings-error").textContent =
          k.toUpperCase() + " 軸最小值必須小於最大值";
        return;
      }
      if (
        next[k + "Scale"] === "log" &&
        [lo, hi].some((v) => v !== "" && Number(v) <= 0)
      ) {
        ctx.$("#scatter-settings-error").textContent = "對數軸範圍必須大於0";
        return;
      }
    }
    ctx.scatterSettings = next;
    ctx.$("#scatter-settings-dialog").close();
    ctx.updateUI();
  };
  ctx
    .$("#distribution-filter")
    .insertAdjacentHTML(
      "beforeend",
      '<label id="swarm-neutral-label"><input type="checkbox" id="swarm-neutral">中性色</label>',
    );
  ctx.$("#swarm-neutral").onchange = (ev) => {
    ctx.scatterSettings.neutral = ev.target.checked;
    ctx.updateUI();
  };
  function axisValue(r, field) {
    if (field === "share") return ctx.shareOf(r, ctx.state.candidate);
    if (field === "votes") return r.total;
    if (field === "margin") return ctx.marginOf(r);
    return ctx.turnoutOf(r);
  }
  ctx
    .$("#distribution-style")
    .insertAdjacentHTML(
      "beforeend",
      '<option value="histogram">得票率直方圖</option><option value="ecdf">累積分布 ECDF</option><option value="box">縣市箱線圖</option><option value="dumbbell">候選人啞鈴圖</option>',
    );
  ctx
    .$(".map-workspace")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="stat-template-controls" class="stat-template-controls" hidden><label>候選人 A<select id="stats-candidate"><option>賴清德</option><option>侯友宜</option><option>柯文哲</option></select></label><label id="stats-other-label">候選人 B<select id="stats-other"><option>侯友宜</option><option>賴清德</option><option>柯文哲</option></select></label></div>',
    );
  ctx.$("#stats-candidate").onchange = (ev) => {
    ctx.state.candidate = ev.target.value;
    ctx.updateUI();
  };
  ctx.$("#stats-other").onchange = (ev) => {
    ctx.statsOther = ev.target.value;
    ctx.updateUI();
  };
  ctx.$("#distribution-style").onchange = (ev) => {
    ctx.state.distribution = ev.target.value;
    ctx.updateUI();
  };
  function drawStatTemplate() {
    ctx.statFinding = null;
    const rs = ctx.scoped().filter(r => Number.isFinite(ctx.shareOf(r,ctx.state.candidate))),
      host = ctx.chartDimensions(),
      cw = host.width,
      ch = host.height,
      svg = ctx.d3.select("#scatter").attr("viewBox", `0 0 ${cw} ${ch}`);
    svg.selectAll("*").remove();
    const mode = ctx.state.distribution,
      candidate = ctx.state.candidate,
      other = ctx.statsOther,
      top = ctx.chartToolsBottom() + 48,
      left = mode === "dumbbell" ? (cw<580 ? 116 : 175) : (cw<580 ? 48 : 75),
      right = cw - (mode==="dumbbell" ? (cw<580 ? 78 : 124) : 35),
      bottom = ch - (mode === "box" && cw<1100 ? 82 : 56) - (ctx.dualMode ? 17 : 0),
      x = ctx.d3.scaleLinear().domain([0, 100]).range([left, right]);
    ctx.$("#stats-candidate").value = candidate;
    ctx.$("#stats-other").value = other;
    const plotColor = ctx.color(ctx.national().candidates.find(c=>c.name===candidate)?.party);
    const narrow = cw<680;
    const upper = Math.max(10, Math.min(100,Math.ceil(((ctx.d3.max(rs,r=>ctx.shareOf(r,candidate))||0)+4)/10)*10));
    svg.style("--plot-color",plotColor);
    if (mode === "ecdf") {
      const nodes = cumulativeRegions(rs, (r) => ctx.shareOf(r, candidate), ctx.keyOf);
      ctx.ecdfValues = new Map(nodes.map((d) => [d.key, d]));
      const y = ctx.d3.scaleLinear().domain([0, 100]).range([bottom, top]);
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("data-axis", "share")
        .attr("transform", `translate(0,${bottom})`)
        .call(ctx.d3.axisBottom(x).ticks(narrow ? 5 : 10).tickFormat((v) => v + "%"));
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
      const staircase = ctx.d3.line().curve(ctx.d3.curveStepAfter)
        .x(d => x(d.x)).y(d => y(d.y))([{x:0,y:0},...nodes,{x:100,y:100}]);
      const wash = svg.append("defs").append("linearGradient").attr("id","ecdf-wash")
        .attr("x2","0%").attr("y2","100%");
      wash.append("stop").attr("stop-color","var(--ink)").attr("stop-opacity",.105);
      wash.append("stop").attr("offset",1).attr("stop-color","var(--ink)").attr("stop-opacity",.015);
      svg.append("path").attr("d",staircase+"L"+right+","+bottom+"Z")
        .attr("fill","url(#ecdf-wash)").attr("pointer-events","none");
      svg.append("path").attr("class","ecdf-line").attr("d",staircase)
        .attr("fill","none").attr("stroke","var(--ink)").attr("stroke-width",1.8);
      const mid = nodes.find(d => d.y >= 50);
      if (mid) ctx.statFinding = {region:mid.r, text:ctx.areaName(mid.r,true)+" 的 "+candidate+" 得票率為 "+ctx.pct(mid.x)+"，有 "+ctx.pct(mid.y)+" 的地區不高於此值。"};
      if (mid && cw > 490 && bottom - top > 175) {
        const tx=x(mid.x),ty=y(50);
        const note = svg.append("g").attr("class","ecdf-half").attr("pointer-events","none");
        note.append("path").attr("d","M"+left+","+ty+"H"+tx+"V"+bottom)
          .attr("stroke","var(--accent)").attr("stroke-dasharray","4 4").attr("fill","none");
        const onRight = mid.x < 58;
        note.append("text").attr("x",tx+(onRight?18:-18)).attr("y",ty+(onRight?29:-18))
          .attr("text-anchor",onRight?"start":"end").text("累積達 50%").attr("fill","var(--muted)");
        note.append("text").attr("x",tx+(onRight?18:-18)).attr("y",ty+(onRight?60:-42))
          .attr("text-anchor",onRight?"start":"end").text(ctx.pct(mid.x))
          .attr("fill","var(--ink)").style("font","26px Georgia,serif");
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
      svg
        .append("text")
        .attr("x", left)
        .attr("y", top - 20)
        .attr("class", "scatter-label")
        .text("累積地區比例（%） · n=" + nodes.length);
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.esc(candidate) +
        ' · 累積分布</div><div class="legend-foot">點色為各地第一名政黨，階梯保留同票率地區。</div>';
    } else if (mode === "histogram") {
      const bins = ctx.d3.bin().domain([0,100]).thresholds(ctx.d3.range(5,100,5))
        .value(r=>ctx.shareOf(r, candidate))(rs);
      const peak=ctx.d3.max(bins,b=>b.length)||1;
      const last = ctx.d3.max(bins.filter(b=>b.length),b=>b.x1)||100;
      const end=Math.min(100,Math.ceil((last+5)/10)*10);
      x.domain([0,end]);
      const y=ctx.d3.scaleLinear().domain([0,peak]).nice().range([bottom,top+20]);
      svg.append("g").attr("class","scatter-axis").attr("data-axis","share")
        .attr("transform","translate(0,"+bottom+")")
        .call(ctx.d3.axisBottom(x).ticks(narrow?5:10).tickPadding(9).tickFormat(v=>v+"%"));
      svg.append("g").attr("class","scatter-axis").attr("data-axis","count")
        .attr("transform","translate("+left+",0)")
        .call(ctx.d3.axisLeft(y).ticks(Math.min(5,peak)).tickSize(-(right-left)).tickPadding(9));
      const grad=svg.append("defs").append("linearGradient").attr("id","share-wash")
        .attr("x2","0%").attr("y2","100%");
      for(const [offset,alpha] of [[0,.84],[1,.48]])grad.append("stop").attr("offset",offset)
        .attr("stop-color",plotColor).attr("stop-opacity",alpha);
      svg.append("text").attr("class","scatter-label").attr("x",left).attr("y",top-16).text("地區數");
      const width=x(5)-x(0), pad=Math.min(5,width*.075), active=bins.filter(b=>b.x0<end);
      const valueText=b=>b.x0+"% ≤ 得票率 "+(b.x1===100?"≤ ":"< ")+b.x1+"% · "+b.length+" 個地區";
      const modal = active.filter(b=>b.length===peak);
      if (modal.length) ctx.statFinding={text:candidate+" 得票率最集中的區間　"+valueText(modal[0])+(modal.length>1?"（共 "+modal.length+" 個區間並列）":"")};
      function selectBin(b) {
        if(!b.length)return;
        ctx.selectSubrange(b.map(ctx.keyOf));
      }
      const bars=svg.selectAll(".histogram-bin").data(active).join("rect")
        .attr("class","histogram-bin").attr("data-count",b=>b.length)
        .attr("x",b=>x(b.x0)+pad/2).attr("width",Math.max(1,width-pad))
        .attr("y",b=>y(b.length)).attr("height",b=>bottom-y(b.length))
        .attr("fill",b=>b.length===peak?plotColor:"url(#share-wash)")
        .attr("role","button").attr("tabindex",b=>b.length?0:-1).attr("aria-label",valueText)
        .on("click",(_,b)=>selectBin(b))
        .on("keydown",(ev,b)=>{if(["Enter"," "].includes(ev.key)){ev.preventDefault();selectBin(b);}});
      bars.append("title").text(valueText);
      const values=svg.append("g").attr("class","bin-totals").attr("pointer-events","none");
      for(const bin of active.filter(b=>b.length)){
        values.append("text").attr("text-anchor","middle").attr("class",bin.length===peak?"bin-peak":null)
          .attr("x",x(bin.x0)+width/2).attr("y",y(bin.length)-10).text(bin.length);
      }
      ctx.$("#legend").innerHTML =
        '<div class="legend-title">' +
        ctx.esc(candidate) +
        ' · 地區得票率分布</div><div class="legend-foot">選取柱形可縮小範圍 · 各區間含下界，不含上界，100% 計入末箱。</div>';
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
        ),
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
          ctx.chartTip(ev, ctx.records[d.county + "/000"]);
          ctx.$("#map-tooltip").innerHTML =
            '<div class="tip-place">' +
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
      const boxes=marks.filter(d=>d.n>1);
      boxes.append("path").attr("class","whisker").attr("fill","none").attr("stroke","var(--ink-2)")
        .attr("d",d=>{
          const x=bx.bandwidth()/2;
          return "M"+x+","+y(d.max)+"V"+y(d.min)+[d.max,d.min].map(v=>"M"+(x-bw*.22)+","+y(v)+"h"+(bw*.44)).join("");
        });
      boxes.append("rect").attr("class","box-quartiles").attr("x",off).attr("width",bw)
        .attr("y",d=>y(d.q3)).attr("height",d=>Math.max(1,y(d.q1)-y(d.q3)))
        .attr("rx",2).attr("fill",plotColor).attr("stroke",plotColor);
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
        ' · 各縣市地區分布</div><div class="legend-foot">箱內線與標值為中位數，箱體為中間一半，兩端為最低與最高值 · 單點表示僅一個地區。</div>';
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
      const delta=r=>ctx.shareOf(r,candidate)-ctx.shareOf(r,other);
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
      marks.append("rect").attr("class","row-hit").attr("fill","transparent")
        .attr("x",12).attr("width",cw-24).attr("y",r=>cy(r)-y.step()/2).attr("height",y.step());
      marks.append("path").attr("d",r=>"M"+left+","+cy(r)+"H"+right)
        .attr("stroke","var(--line)").attr("stroke-dasharray","2 4").attr("fill","none");
      marks.append("text").attr("x",cw-20).attr("y",r=>cy(r)+5)
        .attr("text-anchor","end").attr("class","pair-delta").text(r=>ctx.sign(delta(r)));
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
  function prepareStatisticsControls() {
    ctx.$("#swarm-neutral-label").hidden =
      ctx.state.chart !== "scatter" || ctx.state.distribution !== "swarm";
    ctx.$("#swarm-neutral").checked = ctx.scatterSettings.neutral;
    const template =
      ["histogram", "ecdf", "box", "dumbbell"].includes(
        ctx.state.distribution,
      ) && !!ctx.hasSharedBallot();
    if (template) {
      const mode = ctx.state.distribution;
      const object=ctx.state.e.startsWith("partylist_")?"政黨":"候選人";
      ctx.$("#stats-candidate").parentNode.firstChild.textContent=object+(mode==="dumbbell"?" A":"");
      ctx.$("#stats-other-label").firstChild.textContent=object+" B";
      ctx.$("#stats-other-label").hidden = mode !== "dumbbell";
      ctx.$("#relative-control").hidden = true;
    }
    ctx.$("#stat-template-controls").hidden =
      ctx.state.chart !== "scatter" || !template;
    for (const option of ctx.$("#distribution-style").options)
      if (["histogram", "ecdf", "box", "dumbbell"].includes(option.value))
        option.disabled = !ctx.hasSharedBallot();
    if (
      !ctx.hasSharedBallot() &&
      ["histogram", "ecdf", "box", "dumbbell"].includes(ctx.state.distribution)
    )
      ctx.state.distribution = "swarm";
    if (ctx.state.chart === "scatter" && template)
      ctx.$("#axes-control").hidden = true;
    if (!ctx.hasSharedBallot()) {
      if (ctx.axes.x === "share") ctx.axes.x = "turnout";
      if (ctx.axes.y === "share") ctx.axes.y = "margin";
    }
    for (const key of ["x", "y"]) {
      ctx.$("#axis-"+key).querySelector("option[value=turnout]").disabled=ctx.state.e==="partylist_2008";
      ctx.$("#axis-" + key).value = ctx.axes[key];
      ctx.$("#axis-" + key).querySelector("option[value=share]").disabled =
        !ctx.hasSharedBallot();
    }
    ctx.$("#axis-candidate-label").hidden =
      !ctx.hasSharedBallot() ||
      !["share"].some((v) => ctx.axes.x === v || ctx.axes.y === v);
    ctx.$("#axis-candidate-label").firstChild.textContent=ctx.state.e.startsWith("partylist_")?"政黨":"候選人";
    ctx.$("#axis-candidate").value = ctx.state.candidate;
    ctx.$("#axes-control").hidden =
      ctx.state.chart !== "scatter" || ctx.state.distribution !== "scatter";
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
        .range([78, cw - 45]),
      sorted = rs.map((r) => ctx.marginOf(r)).sort(ctx.d3.ascending),
      svg = ctx.d3.select("#scatter");
    const top = ctx.chartToolsBottom() + 62,
      values = [0.25, 0.5, 0.75].map((q) => ctx.d3.quantileSorted(sorted, q));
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
      svg
        .append("text")
        .attr("class", "swarm-quantile-label")
        .attr("x", values[2]-values[0] > 0 && x(values[1])-x(values[0])>115 && x(values[2])-x(values[1])>115 ? Math.max(130,Math.min(cw-100,x(value))) : 78 + ((cw - 123) * i) / 2)
        .attr("y", top - 22)
        .attr("text-anchor", x(values[1])-x(values[0])>115 && x(values[2])-x(values[1])>115 ? "middle" : i===0?"start":i===1?"middle":"end")
        .attr("font-size", 13)
        .attr("fill", i === 1 ? "#76501f" : "#536575")
        .text(["Q1 ", "中位數 ", "Q3 "][i] + value.toFixed(2) + " pp");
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
    for (const dot of savedDots) dot.remove();
    svg.selectAll("*").interrupt();
    svg.selectAll("*").remove();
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
    svg
      .append("text")
      .attr("class", "scatter-label")
      .attr("x", left)
      .attr("y", top - 35)
      .text(
        ctx.labels[ctx.axes.y] +
          (ctx.axes.y === "share" ? " · " + ctx.state.candidate : "") +
          (settings.yScale === "log" ? " · 對數" : ""),
      );
    svg
      .append("text")
      .attr("class", "scatter-label")
      .attr("x", right)
      .attr("y", bottom + 57)
      .attr("text-anchor", "end")
      .text(
        ctx.labels[ctx.axes.x] +
          (ctx.axes.x === "share" ? " · " + ctx.state.candidate : "") +
          (settings.xScale === "log" ? " · 對數" : ""),
      );
    if (settings.quadrants && eligible.length) {
      for (const k of ["x", "y"]) {
        const median = ctx.d3.median(eligible, (r) =>
          ctx.axisValue(r, ctx.axes[k]),
        );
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
      }
      svg
        .append("text")
        .attr("class", "scatter-label")
        .attr("x", left)
        .attr("y", top - 16)
        .text("虛線：目前範圍地區中位數（等權）");
    }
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
          .attr("y", top - 16)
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
    if (!publication && savedDots.length && motionDuration()) {
      dots.interrupt("coordinates").transition("coordinates").duration(motionDuration("layout"))
        .ease(ctx.d3.easeCubicInOut).attr("cx", d => d.x).attr("cy", d => d.y);
      for (const axis of svg.selectAll(".scatter-axis,.scatter-label").nodes())
        animateMotion(axis, "axis", [{opacity:.25},{opacity:1}], "data");
    } else dots.attr("cx", d => d.x).attr("cy", d => d.y);
    if (!publication) ctx.wireChart(dots);
    else dots.attr("data-region-key", (d) => d.key);
    if (!publication) {
      const field=ctx.axes.y, best=ctx.d3.greatest(visible,r=>ctx.axisValue(r,field));
      const label={turnout:"投票率",share:ctx.state.candidate+" 得票率",votes:"有效票",margin:"前兩名差距"}[field];
      const value=best && ctx.axisValue(best,field);
      ctx.statFinding=best ? {region:best,text:"縱軸最高　"+ctx.areaName(best,true)+"　"+label+" "+
        (field==="votes"?ctx.fmt(value)+" 票":field==="margin"?value.toFixed(2)+" 個百分點":ctx.pct(value))} : null;
    }
    if(cw>700 && nodes.length>8){
      svg.append("path").attr("class","marginal-rug").attr("pointer-events","none")
        .attr("stroke","var(--ink-2)").attr("stroke-opacity",.24)
        .attr("d",nodes.map(d=>"M"+d.x+","+(top-8)+"v6M"+(right+3)+","+d.y+"h6").join(""));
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
  function serializeStatisticsRoute(p) {
    for (const [k, v] of Object.entries(ctx.axes)) p.set("axis-" + k, v);
    if (
      !ctx.isLeg() &&
      (ctx.axes.x === "share" ||
        ctx.axes.y === "share" ||
        ["histogram", "ecdf", "box", "dumbbell"].includes(
          ctx.state.distribution,
        ))
    )
      p.set("candidate", ctx.state.candidate);
    if (ctx.state.distribution === "dumbbell") p.set("other", ctx.statsOther);
    if (ctx.state.chart === "scatter")
      for (const [k, v] of Object.entries(ctx.scatterSettings))
        if (v !== "") p.set("plot-" + k, String(v));
  }
  function parseStatisticsRoute(p) {
    ctx.statsOther = ctx.ballotNames().includes(p.get("other"))
      ? p.get("other")
      : ctx.ballotNames()[1] || "";
    for (const k of ["x", "y"])
      ctx.axes[k] = ctx.labels[p.get("axis-" + k)]
        ? p.get("axis-" + k)
        : k === "x"
          ? "turnout"
          : "margin";
    ctx.axes.size = p.get("axis-size") === "fixed" ? "fixed" : "votes";
    ctx.axes.color = p.get("axis-color") === "county" ? "county" : "party";
    for (const k of Object.keys(ctx.axes))
      ctx.$("#axis-" + k).value = ctx.axes[k];
    for (const [k, v] of Object.entries(ctx.scatterSettings)) {
      const raw = p.get("plot-" + k);
      if (typeof v === "boolean")
        ctx.scatterSettings[k] =
          raw == null ? k === "quadrants" : raw === "true";
      else if (k.endsWith("Scale"))
        ctx.scatterSettings[k] = raw === "log" ? "log" : "linear";
      else
        ctx.scatterSettings[k] =
          raw !== null && raw !== "" && Number.isFinite(Number(raw)) ? raw : "";
    }
    for (const k of ["x", "y"]) {
      const lo = ctx.scatterSettings[k + "Min"],
        hi = ctx.scatterSettings[k + "Max"];
      if (
        (lo !== "" && hi !== "" && Number(lo) >= Number(hi)) ||
        (ctx.scatterSettings[k + "Scale"] === "log" &&
          [lo, hi].some((v) => v !== "" && Number(v) <= 0))
      )
        ctx.scatterSettings[k + "Min"] = ctx.scatterSettings[k + "Max"] = "";
    }
  }
}
