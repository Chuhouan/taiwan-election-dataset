import { candidatePortrait } from "../ui/candidate-portraits.js";
import { electedMark } from "../ui/elected-mark.js";
import { partyIcon, partySwatch } from "../ui/party-emblems.js";
/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    nationalHistoryExportXML,
    historyPartyColor,
    renderHistory,
    openNationalHistory,
    parseNationalHistoryRoute,
    serializeNationalHistoryRoute,
  });
  /* National presidential history is loaded only when the reader opens it. */
  ctx.historyAsset = null;
  ctx.historyYear = 2024;
  ctx.historyMetric = "winner";
  ctx
    .$(".app-header nav")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="history-open">歷史選舉</button>',
    );
  document.body.insertAdjacentHTML(
    "beforeend",
    `<dialog id="history-dialog" aria-labelledby="history-title"><header class="history-header"><div><span>1996 — 2024 · 全國資料</span><h2 id="history-title">總統直選歷屆結果</h2></div><button id="history-close" aria-label="關閉歷屆總統">×</button></header><div class="history-body"><div class="history-topline"><div><b>總統選舉趨勢</b><p>得票率與投票率分別採用各屆有效票、選舉人數為分母。</p></div><label>觀察指標<select id="history-metric"><option value="winner">當選得票率</option><option value="turnout">投票率</option><option value="margin">前兩名差距</option><option value="structure">候選人得票結構</option></select></label></div><div id="history-years" class="history-years" aria-label="選舉年份"></div><div class="history-grid"><section class="history-chart-panel"><div class="history-chart-heading"><b id="history-chart-title"></b><span id="history-chart-unit"></span></div><svg id="history-chart" viewBox="0 0 900 430" role="img" aria-label="歷屆總統選舉全國統計圖"></svg><p id="history-method" class="history-method"></p></section><aside id="history-detail" class="history-detail"></aside></div><footer class="history-source">資料：<a href="https://db.cec.gov.tw/ElecTable" target="_blank" rel="noopener">中央選舉委員會選舉資料庫 ↗</a> · 全國票數與縣市加總核對；2008、2012、2024另抽查中選會公告。僅比較全國，未假設歷史行政區對應。</footer></div></dialog>`,
  );
  ctx
    .$("#history-close")
    .insertAdjacentHTML(
      "beforebegin",
      '<div class="history-downloads"><button id="history-csv">CSV</button><button id="history-svg">SVG</button><button id="history-png">PNG</button></div>',
    );
  ctx.$("#history-csv").onclick = () => {
    if (!ctx.historyAsset) return;
    ctx.csvTable(
      [
        "年份",
        "候選人",
        "政黨",
        "票數",
        "得票率",
        "有效票",
        "投票數",
        "選舉人數",
        "投票率",
        "全國當選",
      ],
      ctx.historyAsset.elections.flatMap((e) =>
        e.candidates.map((c) => [
          e.year,
          c.name,
          c.party,
          c.votes,
          c.share,
          e.validVotes,
          e.cast,
          e.eligible,
          e.turnout,
          c.elected ? "是" : "否",
        ]),
      ),
      "臺灣總統1996-2024全國結果.csv",
    );
  };
  function nationalHistoryExportXML() {
    if (!ctx.historyAsset) return null;
    return ctx.standaloneSVGPanel(
      ctx.$("#history-chart"),
      "臺灣總統直選 · " + ctx.$("#history-chart-title").textContent,
      "1996–2024 · 全國統計；各屆分母詳見CSV",
    );
  }
  ctx.$("#history-svg").onclick = () => {
    const xml = ctx.nationalHistoryExportXML();
    if (xml)
      ctx.saveBlob(
        new Blob([xml], { type: "image/svg+xml;charset=utf-8" }),
        "臺灣總統歷屆-" +
          ctx.$("#history-metric").selectedOptions[0].textContent +
          ".svg",
      );
  };
  ctx.$("#history-png").onclick = () => {
    const xml = ctx.nationalHistoryExportXML();
    if (xml)
      ctx.downloadPNG(
        xml,
        "臺灣總統歷屆-" +
          ctx.$("#history-metric").selectedOptions[0].textContent,
      );
  };
  function historyPartyColor(p) {
    if (p.includes("民主進步")) return "#16804f";
    if (p.includes("國民黨")) return "#2758b5";
    if (p.includes("民眾黨")) return "#36a8af";
    if (p.includes("親民黨")) return "#d3873b";
    if (p.includes("新黨")) return "#a18a37";
    return "#7b8792";
  }
  function renderHistory() {
    if (!ctx.historyAsset) return;
    const years = ctx.historyAsset.elections,
      selected = years.find((d) => d.year === ctx.historyYear) || years.at(-1);
    ctx.historyYear = selected.year;
    ctx.$("#history-years").innerHTML = years
      .map(
        (d) =>
          '<button data-history-year="' +
          d.year +
          '" aria-pressed="' +
          (d.year === ctx.historyYear) +
          '"><span>' +
          d.year +
          '</span><i style="background:' +
          ctx.historyPartyColor(d.candidates[0].party) +
          '"></i></button>',
      )
      .join("");
    ctx.$$("[data-history-year]").forEach(
      (b) =>
        (b.onclick = () => {
          ctx.historyYear = +b.dataset.historyYear;
          ctx.renderHistory();
        }),
    );
    function detail(e, preview) {
      const w = e.candidates[0], previous = years[years.indexOf(e)-1];
      const mode = ctx.historyMetric, margin = mode === "margin";
      const change = previous && !stacked ? val(e) - val(previous) : null;
      const summary = mode === "turnout" ? ctx.fmt(e.cast) + " 人投票 ／ " + ctx.fmt(e.eligible) + " 選舉人"
        : margin ? ctx.esc(w.name) + " − " + ctx.esc(e.candidates[1].name) + "　／　有效票"
        : ctx.fmt(w.votes) + " 票　／　" + ctx.fmt(e.validVotes) + " 有效票";
      const panel = ctx.$("#history-detail");
      panel.dataset.year = e.year;
      panel.dataset.preview = preview;
      panel.innerHTML =
        candidatePortrait(w.name, "president_" + e.year) +
        '<div class="history-detail-year">' + e.year + '<small>' + (preview ? "預覽 · 點選固定" : "已選年份") +
        '</small></div><h3>' + partyIcon(w.party) + ctx.esc(w.name) + electedMark + '</h3><p>' + ctx.esc(w.party) +
        '</p><div class="history-big">' +
        (margin ? val(e).toFixed(2) + '<small class="history-pp"> 個百分點</small>' :
          ctx.pct(val(e)).replace("%","<small>%</small>")) +
        '</div><p>' + summary + '</p><div class="history-change">' +
        (change === null ? (stacked ? "各候選人得票率" : "首屆總統直選") :
          metric + "較 " + previous.year + " 年 " + (change > 0 ? "+" : "") + change.toFixed(2) + " 個百分點") +
        '</div><div class="history-detail-stats"><div><small>' +
        (mode === "turnout" ? "當選得票率" : "投票率") + '</small><b>' +
        ctx.pct(mode === "turnout" ? w.share : e.turnout) + '</b></div><div><small>' +
        (margin ? "當選得票率" : "前兩名差距") + '</small><b>' +
        (margin ? ctx.pct(w.share) : e.margin.toFixed(2) + " 個百分點") +
        '</b></div></div><div class="history-candidates">' +
        e.candidates
          .map(
            (c) =>
              '<div><span>' + partySwatch(c.party, ctx.historyPartyColor(c.party)) + ctx.esc(c.name) +
              "</span><b>" +
              ctx.pct(c.share) +
              '</b></div><div class="history-track"><i style="width:' +
              c.share +
              "%;background:" +
              ctx.historyPartyColor(c.party) +
              '"></i></div>',
          )
          .join("") +
        '</div><p class="history-note">投票 ' +
        ctx.fmt(e.cast) +
        " 人／選舉人 " +
        ctx.fmt(e.eligible) +
        " 人</p>";
    }
    const svg = ctx.d3.select("#history-chart"),
      chartWidth = Math.max(600, ctx.$("#history-chart").clientWidth),
      chartHeight = Math.min(500,Math.max(385,chartWidth * .42));
    svg.attr("viewBox", "0 0 " + chartWidth + " " + chartHeight);
    svg.selectAll("*").remove();
    const x = ctx.d3
        .scalePoint()
        .domain(years.map((d) => d.year))
        .range([84, chartWidth - 48]),
      bottom = chartHeight - 52,
      top = 48;
    const metric = {
      winner: "當選得票率",
      turnout: "投票率",
      margin: "前兩名差距",
      structure: "各候選人得票結構",
    }[ctx.historyMetric];
    ctx.$("#history-chart-title").textContent = metric;
    ctx.$("#history-chart-unit").textContent =
      ctx.historyMetric === "margin" ? "百分點" : "%";
    const val = (d) =>
      ctx.historyMetric === "turnout"
        ? d.turnout
        : ctx.historyMetric === "margin"
          ? d.margin
          : d.candidates[0].share;
    const stacked = ctx.historyMetric === "structure";
    detail(selected, false);
    const ymax = stacked ? 100 : Math.min(100, Math.ceil((ctx.d3.max(years,val)+3)/10)*10);
    const ymin = stacked ? 0 : Math.max(0, Math.floor((ctx.d3.min(years,val)-4)/10)*10);
    const y = ctx.d3.scaleLinear().domain([ymin,ymax]).range([bottom,top]);
    const grad = svg.append("defs").append("linearGradient").attr("id","history-ink")
      .attr("x1","0%").attr("x2","0%").attr("y1","0%").attr("y2","100%");
    for(const [at,opacity] of [[0,.24],[.55,.085],[1,0]])
      grad.append("stop").attr("offset",at).attr("stop-color","#317f83").attr("stop-opacity",opacity);
    const activeYear = ctx.historyYear;
    svg.append("line").attr("class","history-cursor")
      .attr("x1",x(activeYear)).attr("x2",x(activeYear)).attr("y1",top-15).attr("y2",bottom)
      .attr("stroke","#b6522d").attr("stroke-width",1.25).attr("stroke-dasharray","3,4");
    svg
      .append("g")
      .attr("class", "history-axis")
      .attr("transform", `translate(52,0)`)
      .call(
        ctx.d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-(chartWidth - 87))
          .tickFormat((d) => d + (ctx.historyMetric === "margin" ? "" : "%")),
      )
      .call((g) => g.select(".domain").remove());
    svg
      .append("g")
      .attr("class", "history-axis")
      .attr("transform", `translate(0,${bottom})`)
      .call(ctx.d3.axisBottom(x).tickSize(0).tickPadding(14))
      .call((g) => g.select(".domain").remove());
    if (ctx.historyMetric === "structure") {
      const width = Math.min(55, ((chartWidth - 120) / years.length) * 0.64);
      for (const item of years) {
        let acc = 0;
        for (const c of item.candidates) {
          const start = acc;
          acc += c.share;
          svg
            .append("rect")
            .attr("x", x(item.year) - width / 2)
            .attr("y", y(acc))
            .attr("height", Math.max(0, y(start) - y(acc)))
            .attr("width", width)
            .attr("fill", ctx.historyPartyColor(c.party))
            .attr("stroke", "var(--paper)")
            .attr("stroke-width",1.5)
            .append("title")
            .text(item.year + " " + c.name + " " + ctx.pct(c.share));
        }
      }
      ctx.$("#history-method").textContent =
        "每柱為該屆全國有效票，色塊是候選人票數占比；政黨名稱按各屆來源記錄，無投票人轉移推論。";
    } else {
      // Connect observed election years with straight segments; the tint fades towards the axis.
      const line = ctx.d3.line().x(d=>x(d.year)).y(d=>y(val(d)))(years);
      svg.append("path").attr("d",line+"V"+bottom+"H"+x(years[0].year)+"Z")
        .attr("fill","url(#history-ink)").attr("pointer-events","none");
      svg.append("path").attr("class","history-trend").attr("d",line)
        .attr("fill","none").attr("stroke","#27676d")
        .attr("stroke-width",3.2).attr("stroke-linejoin","round").attr("stroke-linecap","round");
      svg.append("circle").attr("class","history-halo").attr("r",15)
        .attr("cx",x(activeYear)).attr("cy",y(val(selected)))
        .attr("fill",ctx.historyPartyColor(selected.candidates[0].party)).attr("fill-opacity",.19);
      svg
        .selectAll(".history-dot")
        .data(years)
        .join("circle")
        .attr("class", "history-dot")
        .attr("cx", (d) => x(d.year))
        .attr("cy", (d) => y(val(d)))
        .attr("r", (d) => (d.year === ctx.historyYear ? 8 : 6))
        .attr("fill", (d) => ctx.historyPartyColor(d.candidates[0].party))
        .attr("stroke", "var(--paper)")
        .attr("stroke-width", 2);
      svg
        .selectAll(".history-value")
        .data(years)
        .join("text")
        .attr("class", "history-value")
        .attr("x", (d) => x(d.year))
        .attr("y", (d,i) => {
          const v = val(d), py = y(v);
          const lower = [years[i-1],years[i+1]].some(row => row && val(row) > v);
          return py + (lower && py < bottom - 20 ? 30 : -21);
        })
        .classed("current",d=>d.year===activeYear)
        .attr("text-anchor", "middle")
        .text(
          (d) =>
            val(d).toFixed(2) + (ctx.historyMetric === "margin" ? "" : "%"),
        );
      ctx.$("#history-method").textContent =
        ctx.historyMetric === "turnout"
          ? "投票率＝投票數 ÷ 選舉人數。"
          : ctx.historyMetric === "margin"
            ? "前兩名差距＝（第一名票數 − 第二名票數）÷ 有效票，以百分點表示。"
            : "當選得票率＝當選候選人票數 ÷ 該屆全國有效票；不等同全體選舉人占比。";
    }
    let observed = selected;
    function inspect(d) {
      if (observed === d) return;
      observed = d;
      const temporary = d !== selected;
      svg.select(".history-cursor").attr("x1", x(d.year)).attr("x2", x(d.year));
      svg.select(".history-halo").attr("cx", x(d.year)).attr("cy", y(val(d)))
        .attr("fill", ctx.historyPartyColor(d.candidates[0].party));
      svg.selectAll(".history-dot").attr("r", row => row === d ? 8 : 6);
      svg.selectAll(".history-value").classed("current", row => row === d);
      ctx.$$("[data-history-year]").forEach(b => b.classList.toggle("preview", temporary && +b.dataset.historyYear === d.year));
      detail(d, temporary);
    }
    svg.on("pointerleave.history", () => inspect(selected));
    ctx.$$("[data-history-year]").forEach(b => {
      b.onpointerenter = () => inspect(years.find(d => d.year === +b.dataset.historyYear));
    });
    ctx.$("#history-years").onpointerleave = () => inspect(selected);
    svg
      .selectAll(".history-target")
      .data(years)
      .join("rect")
      .attr("class", "history-target")
      .attr("x", (d) => x(d.year) - x.step()/2)
      .attr("y", top)
      .attr("width", x.step())
      .attr("height", bottom - top)
      .attr("fill", "transparent")
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr(
        "aria-label",
        (d) =>
          d.year +
          " 年 " +
          metric +
          " " +
          (ctx.historyMetric === "structure"
            ? "查看候選人"
            : val(d).toFixed(2)),
      )
      .on("pointerenter", (_, d) => inspect(d))
      .on("click", (_, d) => {
        ctx.historyYear = d.year;
        ctx.renderHistory();
      })
      .on("keydown", (ev, d) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          ctx.historyYear = d.year;
          ctx.renderHistory();
        }
      });
    svg
      .attr("data-ready", "true")
      .attr("data-metric", ctx.historyMetric)
      .attr("data-year", ctx.historyYear);
    ctx.updateHash();
  }
  async function openNationalHistory() {
    ctx.presentHistoryNavigation?.("national");
    const dialog = ctx.$("#history-dialog");
    if (!dialog.open) ctx.showHistoryPage ? ctx.showHistoryPage(dialog) : dialog.showModal();
    if (!ctx.historyAsset) {
      ctx.$("#history-detail").textContent = "載入全國歷史資料…";
      try {
        const response = await fetch("history.json");
        if (!response.ok) throw Error("history");
        ctx.historyAsset = await response.json();
      } catch {
        ctx.$("#history-detail").textContent = "歷史資料載入失敗，請重新開啟。";
        return;
      }
    }
    ctx.renderHistory();
  }
  ctx.$("#history-open").onclick = ctx.openNationalHistory;
  ctx.$("#history-close").onclick = () => {
    ctx.$("#history-dialog").close();
    ctx.updateHash();
  };
  ctx
    .$("#history-dialog")
    .addEventListener("cancel", () => requestAnimationFrame(ctx.updateHash));
  ctx.$("#history-metric").onchange = (ev) => {
    ctx.historyMetric = ev.target.value;
    ctx.renderHistory();
  };

  function parseNationalHistoryRoute(p) {
    if (
      !p.has("national-history") ||
      p.has("history-region") ||
      p.has("archive")
    ) {
      if (ctx.$("#history-dialog").open) ctx.$("#history-dialog").close();
      return;
    }
    const year = +p.get("national-history");
    ctx.historyYear =
      year >= 1996 && year <= 2024 && (year - 1996) % 4 === 0 ? year : 2024;
    ctx.historyMetric = ["winner", "turnout", "margin", "structure"].includes(
      p.get("national-metric"),
    )
      ? p.get("national-metric")
      : "winner";
    ctx.$("#history-metric").value = ctx.historyMetric;
    requestAnimationFrame(ctx.openNationalHistory);
  }
  function serializeNationalHistoryRoute(p) {
    if (ctx.$("#history-dialog").open) {
      p.set("national-history", ctx.historyYear);
      p.set("national-metric", ctx.historyMetric);
    }
  }

  ctx.historyChartWidth = 0;
  new ResizeObserver((entries) => {
    const width = Math.round(entries[0].contentRect.width);
    if (ctx.$("#history-dialog").open && width !== ctx.historyChartWidth) {
      ctx.historyChartWidth = width;
      requestAnimationFrame(ctx.renderHistory);
    }
  }).observe(ctx.$(".history-chart-panel"));
}
