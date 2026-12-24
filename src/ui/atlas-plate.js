import {ballotPairs} from "../data/ballot-pairs.js";
import { partyIcon } from "./party-emblems.js";
import { candidateMark } from "./elected-mark.js";
import { candidatePortrait } from "./candidate-portraits.js";

export function installAtlasPlate(ctx) {
  const { $, fmt, esc } = ctx,
    body = document.body;
  const plate = document.createElement("section");
  plate.id = "atlas-plate";
  plate.setAttribute("aria-label", "版圖讀數");
  $("#map-host").append(plate);
  plate.innerHTML = '<div id="plate-numbers"></div><nav></nav>';
  const actions = plate.querySelector("nav");
  const button = (name, call) => {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = name;
    node.onclick = call;
    actions.append(node);
    return node;
  };
  const drill = button("轄內鄉鎮", () => $("#inspection-use-scope").click()),
    compare = button("加入對照", () => $("#inspection-compare").click()),
    history = button("歷屆變化", () => $("#inspection-history").click()),
    details = button("完整結果", () => $("#detail-toggle").click()),
    rank = button("地區對照 ↗", () =>
      ctx.setAtlasView("compare", ctx.state.key ? "rank" : false),
    );
  const numbers = $("#plate-numbers");
  numbers.addEventListener("click", (ev) => {
    const select = ev.target.closest("[data-show-share]");
    if (select) {
      const card = [...ctx.$$("#national-scores [data-national]")].find(b => b.dataset.national === select.dataset.showShare);
      card?.click();
      return;
    }
    if (ev.target.closest(".plate-rank")) rank.click();
    if (!ev.target.closest(".plate-all")) return;
    const datum = displayed || primary, party = ctx.partyBallot();
    const place = displayed ? ctx.areaName(displayed,true) : title;
    import("./all-returns.js").then(({showReturns})=>showReturns(ctx,datum,party,place));
  });
  let fixed,
    primary,
    displayed,
    rows = [],
    ranks,
    counts,
    title;
  const isMap = () =>
    ctx.atlasDesktop.matches && ctx.state.chart === "map" && !ctx.dualMode && ctx.catalogElection()?.geo !== false;
  ctx.compactInspection = () =>
    ctx.atlasView === "compare" ||
    (ctx.state.chart === "bubble" && ctx.chartOptions.bubbleLayout === "county" && !ctx.chartOptions.bubbleParty &&
      ctx.atlasDesktop.matches && !!$("#chart-pane.side-reading .bubble-reading:not([hidden])")) ||
    (isMap() &&
      !$("#map-host").classList.contains("map-transformed") &&
      $("#map-host").clientWidth >= 950 &&
      !body.classList.contains("conditions-open"));
  ctx.usePlateReading = () => !plate.hidden && plate.offsetWidth > 0;
  const header = (name, kind) =>
    "<header><strong>" +
    esc(name) +
    "</strong><small>" +
    kind +
    "</small></header>";
  function lead(value, unit, label, note = "", order = "") {
    const width = String(value).length > 6 ? " data-long" : "";
    return (
      '<div class="plate-lead"><p>' +
      esc(label) +
      (order ? '<button type="button" class="plate-rank">' + esc(order) + "</button>" : "") +
      "</p><b" + width + ">" + esc(String(value)) + "<em>" +
      esc(unit) + "</em></b>" + note + "</div>"
    );
  }
  function row(name, party, rate, number, person, votes, mark = "") {
    const mate=person && ctx.state.e.startsWith("president") && ballotPairs[ctx.CFG[ctx.state.e].year]?.[name];
    const shortcut = ctx.hasSharedBallot() && ctx.canUseMetric("share") && votes != null;
    return (
      '<li style="--pigment:' +
      ctx.color(party) +
      ";--share:" +
      rate +
      '%">' +
      (person ? candidatePortrait(name, ctx.state.e, party) : "") +
      "<span>" +
      partyIcon(party, ctx.state.e) +
      (mate ? '<span class="plate-ticket"><span>'+esc(name)+mark+'</span><small>'+esc(mate)+'</small></span>' : esc(name) + mark) +
      "</span>" +
      (votes == null ? "" : '<small class="plate-tally">' + fmt(votes) + ' 票</small>') +
      "<b>" +
      number +
      "</b>" + (shortcut ? '<button class="plate-shortcut" data-show-share="'+esc(name)+'" title="查看'+esc(name)+'各地得票率" aria-label="查看'+esc(name)+'各地得票率"></button>' : "") + "</li>"
    );
  }
  function paint(r) {
    if (
      !isMap() ||
      !body.classList.contains("detail-closed") ||
      !rows.length ||
      plate.hidden
    )
      return;
    if (!ctx.valid(r)) r = fixed;
    if (displayed === r) return;
    displayed = r;
    const concrete = !!r;
    const place = concrete ? ctx.areaName(r, true) : title;
    let html = header(
      place,
      concrete ? (r === fixed ? "固定查看" : "游標位置") : "分析範圍",
    );
    if (!concrete && counts) {
      const seats = ctx.isLeg() || ctx.catalogElection()?.entry.workbench.singleDistricts;
      const unit = seats ? "席" : "地區";
      html +=
        lead(rows.length, unit, seats ? "區域席次" : "各地第一名政黨") +
        "<ol>" +
        counts
          .slice(0, 4)
          .map(([party, n]) =>
            row(party, party, (100 * n) / rows.length, n + "<small>" + unit + "</small>", false),
          )
          .join("") +
        "</ol>";
      if (counts.length > 4) html += "<small>僅列領先地區數前四名</small>";
    } else {
      const datum = r || primary;
      if (!datum?.total) return;
      const [a, b] = datum.candidates;
      const index = ranks.get(r);
      const metric = ctx.state.metric;
      if (metric === "share" && ctx.hasSharedBallot()) {
        const candidate = datum.candidates.find(c => c.name === ctx.state.candidate);
        html += lead(candidate ? (candidate.votes * 100 / datum.total).toFixed(2) : "—", "%", ctx.state.candidate+" · 得票率",
          '<button class="plate-reset" type="button">回到第一名</button>');
      } else if ((r || (primary && metric!=="swing")) && metric !== "winner" && ctx.markReadout) {
        const mark = ctx.markReadout(datum);
        const value = Number.isFinite(mark.value)
          ? mark.unit === "票"
            ? fmt(mark.value)
            : mark.value.toFixed(2)
          : "—";
        html += lead(
          value, mark.unit, mark.label + (metric === "runner" ? " · 第二名" : ""),
          metric === "bivariate"
            ? "<span><em>投票率</em>" + ctx.pct(ctx.turnoutOf(datum)) + "</span>"
            : "",
        );
      } else {
        html += b
          ? lead(
              fmt(a.votes - b.votes), "票", "前兩名差距",
              "<span>" + (((a.votes - b.votes) * 100) / datum.total).toFixed(2) +
                "<em>個百分點</em></span>",
              index && r === fixed ? "勝差排名　" + index + " / " + ranks.size : "",
            )
          : lead(fmt(datum.total), "票", "同額競選", "<span>有效票</span>");
      }
      html +=
        "<ol>" +
        datum.candidates
          .slice(0, 3)
          .map((c) => {
            const share = (c.votes * 100) / datum.total;
            const list = ctx.partyBallot();
            return row(
              list ? c.party : c.name,
              c.party,
              share,
              share.toFixed(2) + "<small>%</small>",
              !list, c.votes, candidateMark(ctx, datum, c),
            );
          })
          .join("") +
        "</ol>";
      if (datum.candidates.length > 3) html += '<button class="plate-all" type="button">查看全部 ' + datum.candidates.length + (ctx.partyBallot()?" 個政黨":" 組候選人") + ' ↗</button>';
    }
    numbers.innerHTML = html;
    if (primary || r) {
      const count=(r || primary)?.total;
      if(count && ctx.state.metric!=="validVotes") {
        const note=document.createElement("span");
        note.className="plate-valid";note.textContent="有效票 "+fmt(count);
        numbers.querySelector("header").append(note);
      }
    }
    const emphasis = ctx.state.metric==="winner" && ["area","symbols"].includes(ctx.mapEncoding);
    numbers.classList.toggle("first-returns",emphasis);
    if (emphasis && numbers.querySelector(".plate-lead")) {
      numbers.append(numbers.querySelector(".plate-lead"));
    }
    const reset = numbers.querySelector(".plate-reset");
    if (reset) reset.onclick = () => {
      const metric = $("#metric-mode");
      metric.value = "winner";
      metric.dispatchEvent(new Event("change",{bubbles:true}));
    };
    numbers.toggleAttribute("data-fixed", !!fixed && fixed === r);
  }
  ctx.refreshAtlasPlate = () => {
    const visible =
      isMap() &&
      body.classList.contains("detail-closed") &&
      ctx.atlasView !== "compare";
    plate.hidden = !visible;
    if (!visible) return;
    rows = ctx.scoped();
    if (!rows.length) {
      plate.hidden = true;
      return;
    }
    const key = ctx.records[ctx.state.key];
    fixed = ctx.valid(key) ? key : null;
    displayed = undefined;
    primary = null;
    counts = null;
    title = ctx.state.brushed.length
      ? "篩選合計"
      : ctx.data.counties[ctx.state.county] || ctx.catalogElection()?.entry.workbench.scope || "全臺";
    if (ctx.hasSharedBallot())
      primary =
        ctx.aggregateCurrentSelection() ||
        ctx.records[(ctx.state.county || "00000") + "/000"];
    else {
      const totals = new Map();
      for (const r of rows) {
        const party = r.candidates[0].party;
        totals.set(party, 1 + (totals.get(party) || 0));
      }
      counts = [...totals].sort((a, b) => b[1] - a[1]);
    }
    const sorted = rows
      .filter((r) => r.candidates.length > 1)
      .sort((a, b) => ctx.marginOf(a) - ctx.marginOf(b));
    ranks = new Map(sorted.map((r, i) => [r, i + 1]));
    drill.hidden =
      !fixed ||
      fixed.town !== "000" ||
      ctx.isLeg() ||
      $("#inspection-use-scope").hidden ||
      $("#inspection-use-scope").disabled;
    drill.textContent = $("#inspection-use-scope").textContent.includes(
      "縣市層級",
    )
      ? "只看此縣市"
      : (fixed ? ctx.areaName(fixed) + " · " : "") + "轄內鄉鎮";
    compare.hidden = !fixed;
    compare.textContent = ctx.state.pins.includes(ctx.state.key)
      ? "查看對照"
      : "加入對照";
    history.hidden = !fixed || $("#inspection-history").hidden;
    history.textContent = fixed?.town === "000" ? "歷屆變化" : "所屬縣市歷屆";
    details.hidden = !fixed;
    rank.textContent = fixed && ranks.has(fixed) ? "完整排名 ↗" : "地區對照 ↗";
    paint(fixed);
  };
  ctx.readAtlasPlate = paint;
}
