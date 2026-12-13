import { contributionProbe } from "../charts/contribution-probe.js";
/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    contributionRows,
    renderContribution,
    renderContributionChart,
    comparisonRecords,
    serializeComparisonRoute,
    parseComparisonRoute,
    renderComparisonWorkspace,
    drawComparisonChart,
  });
  ctx
    .$(".workspace-actions")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="contribution-open" title="分析候選人的票源、淨領先與地區優勢">票源分析</button>',
    );
  document.body.insertAdjacentHTML(
    "beforeend",
    '<dialog id="contribution-dialog"><div class="dialog-header"><div><small id="contribution-range"></small><h2>選票貢獻分析</h2></div><button id="contribution-close" aria-label="關閉貢獻分析">×</button></div><div class="dialog-body"><div class="contribution-options"><label>候選人 A<select id="contribution-a"></select></label><label>比較候選人 B<select id="contribution-b"></select></label></div><p>全國貢獻＝地區A票數÷A全國票數；淨領先＝A票數−B票數；相對優勢＝A地區得票率−A全國得票率。累積比例依A票數由大至小加總。</p><div id="contribution-table"></div></div></dialog>',
  );
  ctx
    .$("#contribution-dialog .contribution-options")
    .insertAdjacentHTML(
      "beforeend",
      '<label>圖表<select id="contribution-view"><option value="curve">累積票源貢獻</option><option value="waterfall">淨領先票數</option></select></label>',
    );
  ctx
    .$("#contribution-table")
    .insertAdjacentHTML(
      "beforebegin",
      '<div class="contribution-visual"><header><strong id="contribution-heading"></strong><button id="contribution-pin" hidden></button><span>滑動讀數 · 點選固定</span></header><svg id="contribution-chart" role="img" aria-label="票源貢獻分析圖"></svg><p id="contribution-chart-note"></p></div>',
    );
  function contributionRows() {
    if (ctx.isLeg()) return [];
    const a = ctx.$("#contribution-a").value,
      b = ctx.$("#contribution-b").value,
      nat = ctx.records["00000/000"].candidates.find((c) => c.name === a);
    let accumulated = 0;
    return ctx
      .scoped()
      .map((r) => {
        const av = r.candidates.find((c) => c.name === a)?.votes || 0,
          bv = r.candidates.find((c) => c.name === b)?.votes || 0;
        return {
          r,
          av,
          net: av - bv,
          contribution: (av / nat.votes) * 100,
          advantage:
            (av / r.total) * 100 -
            (nat.votes / ctx.records["00000/000"].total) * 100,
        };
      })
      .sort((x, y) => y.av - x.av)
      .map((d) => ({ ...d, cumulative: (accumulated += d.contribution) }));
  }
  function renderContribution() {
    ensurePair("a");
    const rs = ctx.contributionRows();
    const region = ctx.state.county ? ctx.data.counties[ctx.state.county] : "全臺";
    const units = rs[0]?.r.town === "000" ? "縣市" : "鄉鎮市區";
    const source = ctx.filterActive ? "條件篩選" : ctx.state.brushed.length ? "選取範圍" : region;
    ctx.$("#contribution-range").textContent = "2024 總統　／　"+source+" · "+rs.length+" 個"+units;
    ctx.$("#contribution-table").innerHTML =
      '<table class="analysis-table"><thead><tr><th>地區</th><th>A票數</th><th>全國貢獻</th><th>累積貢獻</th><th>A−B票數</th><th>相對全國優勢</th></tr></thead><tbody>' +
      rs
        .map(
          (d) =>
            "<tr><td>" +
            ctx.esc(ctx.areaName(d.r, true)) +
            "</td><td>" +
            ctx.fmt(d.av) +
            "</td><td>" +
            ctx.pct(d.contribution) +
            "</td><td>" +
            ctx.pct(d.cumulative) +
            "</td><td>" +
            ctx.fmt(d.net) +
            "</td><td>" +
            ctx.sign(d.advantage) +
            " pp</td></tr>",
        )
        .join("") +
      "</tbody></table>";
    ctx.renderContributionChart(rs);
    if (ctx.showStudyPage) ctx.updateHash();
  }
  function renderContributionChart(rs) {
    const svg = ctx.d3
      .select("#contribution-chart")
      .attr("viewBox", "0 0 900 270");
    svg.on(".probe",null).selectAll("*").remove();
    ctx.$("#contribution-pin").hidden = true;
    const left = 75,
      right = 875,
      top = 20,
      bottom = 220,
      note = ctx.$("#contribution-chart-note"),
      a = ctx.$("#contribution-a").value,
      b = ctx.$("#contribution-b").value;
    const curve = ctx.$("#contribution-view").value === "curve";
    ctx.$("#contribution-heading").textContent = curve ? a + " · 累積全國得票占比" : a + " − " + b + " · 淨領先票數";
    if (!rs.length) {
      note.textContent = "目前範圍沒有符合的地區。";
      return;
    }
    if (curve) {
      const x = ctx.d3
          .scaleLinear()
          .domain([0, rs.length])
          .range([left, right]),
        y = ctx.d3.scaleLinear().domain([0, 100]).range([bottom, top]),
        points = [
          { index: 0, cumulative: 0 },
          ...rs.map((d, i) => ({ ...d, index: i + 1 })),
        ];
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("transform", `translate(0,${bottom})`)
        .call(ctx.d3.axisBottom(x).ticks(Math.min(7,rs.length)).tickFormat(ctx.d3.format("d")));
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("transform", `translate(${left},0)`)
        .call(
          ctx.d3
            .axisLeft(y)
            .ticks(5)
            .tickFormat((d) => d + "%")
            .tickSize(-(right - left)),
        );
      const last = points.at(-1);
      const color=ctx.color(ctx.records["00000/000"].candidates.find(c=>c.name===a).party);
      const path = ctx.d3.line().x(d=>x(d.index)).y(d=>y(d.cumulative))(points);
      const tint=svg.append("defs").append("linearGradient").attr("id","contribution-tint")
        .attr("x2","0%").attr("y2","100%");
      tint.append("stop").attr("stop-color",color).attr("stop-opacity",.24);
      tint.append("stop").attr("offset",1).attr("stop-color",color).attr("stop-opacity",.015);
      svg.append("path").attr("d",path+"L"+right+","+bottom+"Z").attr("fill","url(#contribution-tint)");
      svg.append("path").attr("d",path).attr("stroke",color).attr("fill","none").attr("stroke-width",2.6);
      const half = points.find(d=>d.cumulative>=50);
      if (half && half.index<rs.length*.7 && rs.length>5) {
        const px=x(half.index),py=y(half.cumulative);
        svg.append("path").attr("d","M"+px+","+py+"V"+bottom).attr("stroke",color).attr("stroke-dasharray","3 4");
        svg.append("circle").attr("cx",px).attr("cy",py).attr("r",9).attr("fill",color).attr("opacity",.18);
        svg.append("circle").attr("cx",px).attr("cy",py).attr("r",4).attr("fill",color);
        svg.append("text").attr("x",px+(px>655?-14:14)).attr("text-anchor",px>655?"end":"start").attr("y",py+24).attr("fill","var(--ink)").style("font-weight",600)
          .text("前 "+half.index+" 個地區達全國一半票源");
      }
      svg.append("circle").attr("cx",right).attr("cy",y(last.cumulative)).attr("r",4).attr("fill",color);
      svg.append("text").attr("class","scatter-label").attr("x",right-4)
        .attr("y",last.cumulative > 75 ? y(last.cumulative)+29 : y(last.cumulative)-15)
        .attr("text-anchor","end").text(ctx.pct(last.cumulative)+" 全國得票");
      note.textContent =
        "依 " +
        a +
        " 的地區票數由多至少累積；分母為其全國票數。目前範圍 " +
        rs.length +
        " 地區，合計 " +
        ctx.pct(last.cumulative) +
        "。橫軸為地區數，並非人口比例。";
      contributionProbe(ctx, svg, rs.map((d,i) => ({
        x:x(i+1), y:y(d.cumulative), lines:[
          (i+1) + "  ·  " + ctx.areaName(d.r,true),
          "累積 " + ctx.pct(d.cumulative),
          ctx.fmt(d.av) + " 票  ·  全國占比 " + ctx.pct(d.contribution)
        ]
      })), rs.map((_,i)=>i));
      return;
    }
    const aggregateByCounty =
        rs.length > 30 && rs.every((d) => d.r.town !== "000"),
      grouped = aggregateByCounty
        ? Array.from(
            ctx.d3.group(rs, (d) => d.r.county),
            ([county, items]) => ({
              county, name: ctx.data.counties[county],
              net: ctx.d3.sum(items, (d) => d.net),
              votes: ctx.d3.sum(items, (d) => d.av),
            }),
          ).sort((a, b) => b.votes - a.votes)
        : rs.map((d) => ({ name: ctx.areaName(d.r, true), net: d.net }));
    let running = 0;
    for (const item of grouped) {
      item.start = running;
      running += item.net;
      item.end = running;
    }
    const x = ctx.d3
        .scaleBand()
        .domain(ctx.d3.range(grouped.length))
        .range([left, right])
        .padding(0.2),
      y = ctx.d3
        .scaleLinear()
        .domain([
          Math.min(
            0,
            ctx.d3.min(grouped, (d) => Math.min(d.start, d.end)),
          ),
          Math.max(
            0,
            ctx.d3.max(grouped, (d) => Math.max(d.start, d.end)),
          ),
        ])
        .nice()
        .range([bottom, top+22]);
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("transform", `translate(${left},0)`)
      .call(
        ctx.d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-(right - left))
          .tickFormat(ctx.d3.format("~s")),
      );
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("transform", `translate(0,${bottom})`)
      .call(
        ctx.d3
          .axisBottom(x)
          .tickValues(
            ctx.d3
              .range(grouped.length)
              .filter(
                (i) => i % Math.max(1, Math.ceil(grouped.length / 7)) === 0,
              ),
          )
          .tickFormat((i) => grouped[i].name.replace(" · ","")) ,
      )
      .select(".domain")
      .remove();
    svg
      .append("line")
      .attr("x1", left)
      .attr("x2", right)
      .attr("y1", y(0))
      .attr("y2", y(0))
      .attr("stroke", "#687787");
    const signedVotes=n=>(n>0?"+":"")+ctx.fmt(n)+" 票";
    const max=ctx.d3.greatest(grouped,d=>Math.abs(d.net));
    svg.append("text").attr("class","scatter-label").attr("x",left).attr("y",17)
      .text("單區差額最大　"+max.name+"　"+signedVotes(max.net));
    svg.append("path").attr("d",grouped.slice(1).map((d,i)=>
      "M"+(x(i)+x.bandwidth())+","+y(d.start)+"H"+x(i+1)).join(""))
      .attr("stroke","var(--ink-2)").attr("stroke-opacity",.6).attr("fill","none");
    svg
      .selectAll(".waterfall-bar")
      .data(grouped)
      .join("rect")
      .attr("class", "waterfall-bar")
      .attr("x", (_, i) => x(i))
      .attr("width", x.bandwidth())
      .attr("y", (d) => y(Math.max(d.start, d.end)))
      .attr("height", (d) => Math.max(1, Math.abs(y(d.start) - y(d.end))))
      .attr("fill", d => d.net>0?"var(--ocean,#387c88)":d.net<0?"var(--accent)":"var(--muted)")
      .attr("fill-opacity", d=>d===max?1:.82)
      .append("title")
      .text(
        (d) =>
          d.name +
          "：" +
          ctx.fmt(d.net) +
          " 票；累積 " +
          ctx.fmt(d.end) +
          " 票",
      );
    svg
      .append("text")
      .attr("class", "scatter-label")
      .attr("x", right)
      .attr("y", 17)
      .attr("text-anchor", "end")
      .text(a+" − "+b+"　合計 "+signedVotes(running));
    note.textContent =
      a +
      " − " +
      b +
      "，依 A 地區票數排序逐步累加。藍綠色為 A 領先，橘色為 B 領先。" +
      (aggregateByCounty
        ? "每欄為目前範圍內同縣市的鄉鎮票數加總。"
        : "每欄一個地區。") +
      "各欄數值可懸停查看。";
    svg.selectAll(".waterfall-bar title").remove();
    contributionProbe(ctx, svg, grouped.map((item,i) => ({
      x:x(i)+x.bandwidth()/2, y:y(item.end),
      lines:[item.name, "淨差 " + signedVotes(item.net), "累積 " + signedVotes(item.end)]
    })), rs.map((d,i) => aggregateByCounty ? grouped.findIndex(g => g.county === d.r.county) : i));
  }
  ctx.$("#contribution-open").onclick = () => {
    if (ctx.state.e!=="president") return;
    const cs = ctx.records["00000/000"].candidates;
    for (const id of ["a", "b"])
      ctx.$("#contribution-" + id).innerHTML = cs
        .map((c) => "<option>" + ctx.esc(c.name) + "</option>")
        .join("");
    ctx.$("#contribution-a").value = ctx.state.candidate;
    ctx.$("#contribution-b").value = cs.find(
      (c) => c.name !== ctx.state.candidate,
    ).name;
    if(ctx.showStudyPage) ctx.showStudyPage("contribution");
    else ctx.$("#contribution-dialog").showModal();
    ctx.renderContribution();
  };
  ctx.$("#contribution-close").onclick = () =>
    ctx.$("#contribution-dialog").close();
  for (const id of ["a", "b", "view"])
    ctx.$("#contribution-" + id).onchange = () => {
      ensurePair(id);
      ctx.renderContribution();
    };
  function ensurePair(id) {
    const a=ctx.$("#contribution-a"), b=ctx.$("#contribution-b");
    if (a.value===b.value) (id==="b" ? a : b).value=ctx.ballotNames().find(n=>n!==a.value);
  }
  ctx.compareBaseline = true;
  ctx.comparisonView = "bars";
  ctx.comparisonMetric = "share";
  ctx.comparisonPair = [0, 1];
  function comparisonRecords() {
    const aggregate = ctx.aggregateCurrentSelection();
    return [
      ...ctx.state.pins.map((k) => ctx.records[k]).filter(Boolean),
      ...(aggregate ? [aggregate] : []),
      ...(!ctx.isLeg() && ctx.compareBaseline
        ? [ctx.records["00000/000"]]
        : []),
    ];
  }
  function serializeComparisonRoute(p) {
    if (!ctx.compareBaseline) p.set("baseline", "0");
    if (ctx.state.drawer === "compare") {
      p.set("comparison-view", ctx.comparisonView);
      p.set("comparison-metric", ctx.comparisonMetric);
      p.set("comparison-pair", ctx.comparisonPair.join(","));
    }
  }
  function parseComparisonRoute(p) {
    ctx.compareBaseline = p.get("baseline") !== "0";
    ctx.comparisonView =
      p.has("comparison-view") ? p.get("comparison-view") === "dumbbell" ? "dumbbell" : "bars" : ctx.state.pins.length === 2 && ctx.hasSharedBallot() ? "dumbbell" : "bars";
    ctx.comparisonAutoSignature = ctx.state.pins.join(",");
    ctx.comparisonMetric = ["turnout", "valid", "margin"].includes(
      p.get("comparison-metric"),
    )
      ? p.get("comparison-metric")
      : "share";
    const pair = (p.get("comparison-pair") || "0,1").split(",").map(Number);
    ctx.comparisonPair =
      pair.length === 2 &&
      pair.every((n) => Number.isInteger(n) && n >= 0 && n <= 4)
        ? pair
        : [0, 1];
  }
  function renderComparisonWorkspace() {
    const aggregate = ctx.aggregateCurrentSelection();
    const signature = ctx.state.pins.join(",");
    if (signature !== ctx.comparisonAutoSignature) {
      if (ctx.hasSharedBallot()) ctx.comparisonView = ctx.state.pins.length === 2 ? "dumbbell" : "bars";
      ctx.comparisonPair = [0, 1];
      ctx.comparisonAutoSignature = signature;
    }
    if (
      ctx.state.drawer !== "compare" ||
      (!ctx.state.pins.length && !aggregate)
    )
      return;
    const baseline = ctx.hasSharedBallot() ? ctx.records["00000/000"] : null,
      rs = ctx.comparisonRecords();
    const names = [
      ...new Set(rs.flatMap((r) => r.candidates.map((c) => c.name))),
    ];
    ctx.$("#compare-content").innerHTML =
      (baseline
        ? '<label class="comparison-baseline"><input id="compare-baseline" type="checkbox" ' +
          (ctx.compareBaseline ? "checked" : "") +
          ">顯示全國基準</label>"
        : "") +
      '<table class="analysis-table compare-matrix"><thead><tr><th>指標</th>' +
      rs
        .map(
          (r) =>
            "<th>" +
            ctx.esc(r.aggregateName || ctx.areaName(r, true)) +
            "</th>",
        )
        .join("") +
      "</tr></thead><tbody>" +
      ["有效票數", "投票率", "較全國投票率", "前兩名差距"]
        .map(
          (name, i) =>
            "<tr><th>" +
            name +
            "</th>" +
            rs
              .map(
                (r) =>
                  "<td>" +
                  (i === 0
                    ? ctx.fmt(r.total)
                    : i === 1
                      ? ctx.pct(ctx.turnoutOf(r))
                      : i === 2
                        ? baseline
                          ? ctx.sign(
                              ctx.turnoutOf(r) - ctx.turnoutOf(baseline),
                            ) + " pp"
                          : "—"
                        : ctx.marginOf(r).toFixed(2) + " pp") +
                  "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      names
        .map(
          (name) =>
            "<tr><th>" +
            ctx.esc(name) +
            "</th>" +
            rs
              .map((r) => {
                const c = r.candidates.find((c) => c.name === name),
                  share = c ? (c.votes / r.total) * 100 : 0;
                return (
                  "<td>" +
                  (c
                    ? '<div class="comparison-bar"><i style="width:' +
                      share +
                      "%;background:" +
                      ctx.color(c.party) +
                      '"></i></div>' +
                      ctx.pct(share)
                    : "—") +
                  "</td>"
                );
              })
              .join("") +
            "</tr>",
        )
        .join("") +
      '</tbody></table><button id="clear-comparison">清除比較地區</button>';
    ctx
      .$("#compare-content")
      .insertAdjacentHTML(
        "afterbegin",
        '<div class="comparison-chart-controls"><label>圖形<select id="comparison-view"><option value="bars">並列橫條</option><option value="dumbbell">兩地區啞鈴</option></select></label><label id="comparison-metric-label">指標<select id="comparison-metric"><option value="share">候選人得票率</option><option value="turnout">投票率</option><option value="valid">有效票</option><option value="margin">前兩名差距</option></select></label><label id="comparison-pair-a-label">地區A<select id="comparison-pair-a"></select></label><label id="comparison-pair-b-label">地區B<select id="comparison-pair-b"></select></label><button id="comparison-svg">圖表 SVG</button></div><div class="comparison-visuals"><svg id="comparison-chart" role="img" aria-label="多地區選舉統計比較"></svg><div class="comparison-table-wrap"></div></div>',
      );
    ctx.$(".comparison-table-wrap").append(ctx.$(".compare-matrix"));
    if (!ctx.hasSharedBallot()) ctx.comparisonView = "bars";
    ctx.$("#comparison-view").value = ctx.comparisonView;
    ctx.$("#comparison-view option[value=dumbbell]").disabled =
      !ctx.hasSharedBallot() || rs.length < 2;
    ctx.$("#comparison-metric").value = ctx.comparisonMetric;
    for (const [id, index] of [
      ["a", 0],
      ["b", 1],
    ]) {
      ctx.comparisonPair[index] = Math.min(
        ctx.comparisonPair[index],
        rs.length - 1,
      );
      ctx.$("#comparison-pair-" + id).innerHTML = rs
        .map(
          (r, i) =>
            '<option value="' +
            i +
            '">' +
            ctx.esc(r.aggregateName || ctx.areaName(r, true)) +
            "</option>",
        )
        .join("");
      ctx.$("#comparison-pair-" + id).value = String(ctx.comparisonPair[index]);
      ctx.$("#comparison-pair-" + id + "-label").hidden =
        ctx.comparisonView !== "dumbbell";
      ctx.$("#comparison-pair-" + id).onchange = (ev) => {
        ctx.comparisonPair[index] = Number(ev.target.value);
        ctx.renderDrawer();
        ctx.updateHash();
      };
    }
    ctx.$("#comparison-metric-label").hidden =
      ctx.comparisonView === "dumbbell";
    ctx.$("#comparison-view").onchange = (ev) => {
      ctx.comparisonView = ev.target.value;
      ctx.renderDrawer();
      ctx.updateHash();
    };
    ctx.$("#comparison-metric").onchange = (ev) => {
      ctx.comparisonMetric = ev.target.value;
      ctx.renderDrawer();
      ctx.updateHash();
    };
    ctx.drawComparisonChart(rs);
    ctx.$("#comparison-svg").onclick = () =>
      ctx.saveBlob(
        new Blob(
          [
            ctx.standaloneSVGPanel(
              ctx.$("#comparison-chart"),
              ctx.CFG[ctx.state.e].year+" "+ctx.CFG[ctx.state.e].title + " · 地區比較",
              "依原始票數計算；比率先加總再計算；資料來源為中選會最終結果",
            ),
          ],
          { type: "image/svg+xml;charset=utf-8" },
        ),
        "臺灣選舉-地區比較.svg",
      );
    if (baseline)
      ctx.$("#compare-baseline").onchange = (ev) => {
        ctx.compareBaseline = ev.target.checked;
        ctx.renderDrawer();
        ctx.updateHash();
      };
    ctx.$("#clear-comparison").onclick = () => {
      ctx.state.pins = [];
      ctx.updateUI();
    };
  }

  function drawComparisonChart(rs) {
    const svg = ctx.d3.select("#comparison-chart"),
      width = 620,
      height = Math.max(320, rs.length * 64 + 80);
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    svg.selectAll("*").remove();
    const left = 150,
      right = 588,
      top = 35,
      bottom = height - 42;
    if (ctx.comparisonView === "dumbbell" && ctx.hasSharedBallot()) {
      const a = rs[ctx.comparisonPair[0]],
        b = rs[ctx.comparisonPair[1]],
        cs = ctx.records["00000/000"].candidates,
        values = cs.flatMap((c) => [
          ctx.shareOf(a, c.name),
          ctx.shareOf(b, c.name),
        ]),
        extent = ctx.d3.extent(values),
        domain = [
          Math.max(0, Math.floor(extent[0] / 5) * 5),
          Math.min(100, Math.ceil(extent[1] / 5) * 5),
        ],
        x = ctx.d3
          .scaleLinear()
          .domain(domain[1] > domain[0] ? domain : [0, 100])
          .range([left, right]),
        y = ctx.d3
          .scalePoint()
          .domain(cs.map((c) => c.name))
          .range([top + 35, bottom - 55]);
      svg
        .append("g")
        .attr("class", "scatter-axis")
        .attr("transform", `translate(0,${bottom})`)
        .call(
          ctx.d3
            .axisBottom(x)
            .ticks(5)
            .tickFormat((v) => v + "%"),
        );
      svg
        .append("text")
        .attr("class", "scatter-label")
        .attr("x", 0)
        .attr("y", 17)
        .text("A " + (a.aggregateName || ctx.areaName(a, true)));
      svg
        .append("text")
        .attr("class", "scatter-label")
        .attr("x", 0)
        .attr("y", 34)
        .text("B " + (b.aggregateName || ctx.areaName(b, true)));
      for (const c of cs) {
        const av = ctx.shareOf(a, c.name),
          bv = ctx.shareOf(b, c.name),
          cy = y(c.name);
        svg
          .append("text")
          .attr("x", 0)
          .attr("y", cy + 4)
          .attr("font-size", 13)
          .attr("fill", ctx.color(c.party))
          .text(c.name);
        svg
          .append("line")
          .attr("x1", x(av))
          .attr("x2", x(bv))
          .attr("y1", cy)
          .attr("y2", cy)
          .attr("stroke", "#7e8d98")
          .attr("stroke-width", 2);
        for (const [value, fill, dy, label] of [
          [av, "#d59224", -12, "A"],
          [bv, "#842cb1", 22, "B"],
        ]) {
          svg
            .append("circle")
            .attr("class", "comparison-dumbbell-point")
            .attr("data-candidate", c.name)
            .attr("data-group", label)
            .attr("data-share", value)
            .attr("cx", x(value))
            .attr("cy", cy)
            .attr("r", 5)
            .attr("fill", fill);
          svg
            .append("text")
            .attr("x", x(value))
            .attr("y", cy + dy)
            .attr("text-anchor", "middle")
            .attr("font-size", 14)
            .attr("fill", fill)
            .text(label + " " + ctx.pct(value));
        }
        svg
          .append("text")
          .attr("x", right)
          .attr("y", cy + 38)
          .attr("text-anchor", "end")
          .attr("font-size", 12)
          .attr("fill", "#526575")
          .text("A−B " + ctx.sign(av - bv) + "pp");
      }
      return;
    }
    const byCandidate = ctx.comparisonMetric === "share",
      max =
        ctx.comparisonMetric === "valid"
          ? ctx.d3.max(rs, (r) => r.total)
          : ctx.comparisonMetric === "margin"
            ? Math.max(10, ctx.d3.max(rs, ctx.marginOf))
            : 100,
      x = ctx.d3
        .scaleLinear()
        .domain([0, max || 1])
        .nice()
        .range([left, right]),
      row = ctx.d3
        .scaleBand()
        .domain(ctx.d3.range(rs.length))
        .range([top, bottom])
        .padding(0.18);
    svg
      .append("g")
      .attr("class", "scatter-axis")
      .attr("transform", `translate(0,${bottom})`)
      .call(
        ctx.d3
          .axisBottom(x)
          .ticks(5)
          .tickFormat((v) =>
            ctx.comparisonMetric === "valid"
              ? ctx.d3.format("~s")(v)
              : v + (ctx.comparisonMetric === "margin" ? "pp" : "%"),
          ),
      );
    rs.forEach((r, i) => {
      const cy = row(i),
        cs = byCandidate
          ? !ctx.hasSharedBallot()
            ? r.candidates.slice(0, 1)
            : ctx.records["00000/000"].candidates.map((c) => ({
                ...c,
                votes: r.candidates.find((x) => x.name === c.name)?.votes || 0,
              }))
          : [
              {
                name: "",
                party: "",
                value:
                  ctx.comparisonMetric === "valid"
                    ? r.total
                    : ctx.comparisonMetric === "turnout"
                      ? ctx.turnoutOf(r)
                      : ctx.marginOf(r),
              },
            ];
      svg
        .append("text")
        .attr("x", left - 12)
        .attr("y", cy + row.bandwidth() / 2 + 4)
        .attr("text-anchor", "end")
        .attr("font-size", 12)
        .attr("fill", "#394856")
        .text(r.aggregateName || ctx.areaName(r, true));
      cs.forEach((c, j) => {
        const value = byCandidate ? (c.votes / r.total) * 100 : c.value,
          y = cy + (j * row.bandwidth()) / cs.length,
          h = Math.min(12, row.bandwidth() / cs.length - 2),
          end = x(value);
        svg
          .append("rect")
          .attr("class", "comparison-value-bar")
          .attr("data-region", r.aggregateName ? "selection" : ctx.keyOf(r))
          .attr("data-candidate", c.name)
          .attr("data-value", value)
          .attr("x", left)
          .attr("y", y)
          .attr("width", Math.max(0, end - left))
          .attr("height", Math.max(2, h))
          .attr("fill", byCandidate ? ctx.color(c.party) : "#5b8b91")
          .append("title")
          .text(c.name + " " + (byCandidate ? ctx.pct(value) : value));
        svg
          .append("text")
          .attr("x", Math.min(right + 25, end + 5))
          .attr("y", y + h)
          .attr("font-size", 12)
          .attr("fill", "#526575")
          .text(
            ctx.comparisonMetric === "valid"
              ? ctx.fmt(value)
              : Number(value).toFixed(2),
          );
      });
    });
    if (byCandidate && ctx.hasSharedBallot())
      ctx.records["00000/000"].candidates.forEach((c, i) => {
        svg
          .append("rect")
          .attr("x", left + i * 135)
          .attr("y", 8)
          .attr("width", 8)
          .attr("height", 8)
          .attr("fill", ctx.color(c.party));
        svg
          .append("text")
          .attr("x", left + i * 135 + 14)
          .attr("y", 16)
          .attr("font-size", 12)
          .attr("fill", "#526575")
          .text(c.name);
      });
  }
}
