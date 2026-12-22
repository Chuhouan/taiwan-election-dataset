import { installGroupOnboarding } from "./group-onboarding.js";
import { installSeatReading } from "./seat-reading.js";
import { installExperienceWorkflow } from "./experience-workflow.js";
import { describeScope } from "../data/scope.js";
import "../styles/desktop-experience.css";
import "../styles/experience.css";
import "../styles/atlas-workspace.css";

const questions = {
  map: "各地的支持版圖有何不同？", hex: "每個地區等權，版圖會如何改變？",
  bubble: "哪些地區的有效票最多？", ternary: "三位候選人在哪些地方勢均力敵？",
  small: "同一地區，候選人的支持度差多少？", scatter: "地區之間的差異如何分布？",
};
const mapReading = {
  winner: "顏色為各地第一名政黨，色彩不表示領先幅度",
  runner: "顏色為各地第二名政黨",
  share: "候選人的有效票占比，顏色越深占比越高",
  margin: "前兩名得票率之差，單位為百分點",
  turnout: "投票數占選舉人數，單位為 %",
  bivariate: "橫向為得票率、縱向為投票率，色塊對應兩個區間",
};
const arrangements = {
  county: "縣市界內重新排列",
  geo: "近似地理排列", party: "按各地第一名政黨排列",
  margin: "按領先差距排列", votes: "按有效票排列",
  rank: "按有效票排序", pack: "緊密排列，位置不表示地理",
  bar: "按各地第一名政黨分組",
};
const distributions = {
  swarm: "每點一地區 · 橫軸為前兩名差距（百分點）",
  histogram: "橫軸為得票率 · 每柱是 5 個百分點區間的地區數",
  ecdf: "橫軸為得票率 · 縱軸為低於或等於該值的地區占比",
  box: "每箱一縣市 · 縱軸為縣內地區得票率",
  dumbbell: "每列一地區 · 兩點為兩位候選人的得票率",
};

export function installDesktopExperience(ctx) {
  const $ = ctx.$;
  $(".analysis-state").insertAdjacentHTML("afterend", `
    <section id="chart-reading-guide" aria-labelledby="chart-question">
      <div><h1 id="chart-question"></h1><span id="chart-guide-context"></span></div>
      <p id="chart-guide-encoding"></p>
      <p id="chart-guide-hint"></p>
      <div id="chart-guide-extra" hidden></div>
    </section>`);
  const guide = $("#chart-reading-guide");
  $(".workspace-heading > div:first-child").append(guide);
  $(".stage-identity").append($("#chart-question"));
  $(".workspace-actions").prepend($("#dual-view"));
  const more = document.createElement("details");
  more.className = "workspace-more";
  more.innerHTML = '<summary>圖表工具</summary><div></div>';
  for (const node of [...$(".workspace-actions").children]) {
    if (node.matches("#dual-view,#detail-toggle,#list-toggle,.workspace-split")) continue;
    more.lastElementChild.append(node);
  }
  $(".workspace-actions").append(more);
  more.lastElementChild.append($("#brush-toggle"));
  more.addEventListener("click", event => { if (event.target.closest("button")) more.open = false; });
  document.addEventListener("pointerdown", event => { if (!more.contains(event.target)) more.open = false; });
  $("#dual-view").textContent = "雙視圖";
  $("#dual-view").title = "在同一分析範圍並排查看地圖與圖表";
  $(".detail-heading").insertAdjacentHTML("afterend", '<p id="inspection-status" hidden></p>');
  $("#detail-result").insertAdjacentHTML("afterend", `
    <div id="inspection-context" hidden><p id="inspection-baseline"></p>
      <div class="inspection-next"><button id="inspection-compare">加入地區比較</button>
        <button id="inspection-use-scope">設為分析範圍</button>
        <button id="inspection-history">查看歷史可比資料</button></div>
      <small id="inspection-history-note"></small>
      <details id="inspection-study"><summary>延伸分析</summary>
        <button data-study="scale-open">比較縣市、鄉鎮與村里</button>
        <button data-study="spatial-open">與相鄰鄉鎮比較</button>
        <button data-study="contribution-open">目前範圍的票源貢獻</button>
      </details>
    </div>`);
  for (const action of ctx.$$("[data-study]")) {
    action.onclick = () => $("#"+action.dataset.study).click();
  }
  $("#inspection-compare").onclick = () => {
    if (!ctx.state.pins.includes(ctx.state.key)) ctx.togglePin();
    ctx.openDrawer("compare");
  };
  const countyGroups = () => [...ctx.groupSelection.a, ...ctx.groupSelection.b]
    .some(key => ctx.records[key]?.town === "000");
  $("#inspection-use-scope").onclick = () => {
    const r = ctx.records[ctx.state.key];
    if (!ctx.valid(r)) return;
    const county = !ctx.isLeg() && r.town === "000";
    if (county && !countyGroups()) return ctx.useCountyScope(r.county);
    // Keep both A/B groups at their original geographic level.
    ctx.saveRange();
    ctx.state.county = county ? "" : r.county;
    if (!ctx.isLeg()) ctx.state.level = county ? "county" : "town";
    ctx.state.brushed = [ctx.keyOf(r)];
    if (ctx.hasConditions()) {
      ctx.conditionBase = [ctx.keyOf(r)];
      ctx.filterSpec.mode = "intersection";
      $("#filter-mode").value = "intersection";
      ctx.applyConditions(false);
    }
    ctx.lastDetail = "";
    ctx.updateUI();
  };
  $("#inspection-history").onclick = async () => {
    const r = ctx.records[ctx.state.key];
    if (!r || ctx.isLeg()) return;
    await ctx.ensureFeature("history");
    ctx.countyHistory.kind = "president";
    ctx.countyHistory.county = r.county;
    ctx.countyHistory.metric = ["winner", "turnout", "margin"].includes(ctx.state.metric) ? ctx.state.metric :
      ctx.state.candidate === "侯友宜" ? "kmt" : "dpp";
    ctx.countyHistory.a = 2020;
    ctx.countyHistory.b = 2024;
    ctx.countyHistory.view = ctx.state.metric === "winner" ? "maps" : "swipe";
    ctx.openCountyHistory();
  };
  $("#filter-summary").insertAdjacentHTML("beforebegin",
    '<p id="filter-preview" role="status" aria-live="polite"></p>');
  const workflow = installExperienceWorkflow(ctx);
  installGroupOnboarding(ctx);
  installSeatReading(ctx);
  if(ctx.data) ctx.renderGroups();
  const preview = () => {
    if (ctx.isLeg()) return;
    const spec = Object.fromEntries(Object.keys(ctx.filterSpec).map(k => [k, $("#filter-" + k).value]));
    const second = Object.fromEntries(Object.keys(ctx.filterSpec2).map(k => [k, $("#filter2-" + k).value]));
    const fields = [...$("#conditions").querySelectorAll('input[type="number"]')];
    const invalid = fields.some(input => !input.validity.valid);
    const blank = fields.every(input => input.value === "");
    const clear = !invalid && blank && ctx.hasConditions();
    const apply = $("#filter-apply");
    apply.dataset.clear = String(clear);
    apply.disabled = invalid || (blank && !clear);
    apply.textContent = clear ? "清除已套用條件" : "設為分析範圍";
    $("#filter-highlight").disabled = invalid || blank;
    $("#filter-sentence").textContent = "";
    if (invalid) {
      $("#filter-preview").textContent = "請輸入 0–100 之間的比率，再預覽或套用條件";
      return;
    }
    if (blank) {
      $("#filter-preview").textContent = clear
        ? "清除後恢復先前範圍，保留固定地區與分組"
        : "先輸入至少一項條件，預覽符合地區與有效票";
      return;
    }
    const result = ctx.evaluateConditions(spec, second, $("#filter-inter").value);
    const sentences = [spec,second].map(group => {
      const words=[];
      if(group.share!=="") words.push(spec.candidate+"得票率不低於 "+group.share+"%");
      if(group.turnout!=="") words.push("投票率不低於 "+group.turnout+"%");
      if(group.margin!=="") words.push("前兩名相差不超過 "+group.margin+" 個百分點");
      return words.join(group.logic==="or"?"，或":"，且");
    }).filter(Boolean);
    $("#filter-sentence").textContent = sentences.join($("#filter-inter").value === "or" ? "；或另一組：" : "；同時另一組：");
    $("#filter-preview").textContent = "預覽 · 符合 " + result.matches.length + "／" + result.rs.length +
      " 地區 · " + (spec.mode === "highlight" ? "高亮有效票 " : "套用後有效票 ") +
      ctx.fmt(ctx.d3.sum(result.result, key => ctx.records[key].total)) + " 票 · " +
      (spec.mode === "highlight" ? "只高亮，分析合計不變" : "套用後作為分析範圍");
  };
  for (const input of $("#conditions").querySelectorAll("input,select"))
    input.addEventListener("input", preview);

  const notes = document.createElement("aside");
  notes.id="map-notes";
  $("#map-host").append(notes);
  function presentNotes() {
    const {chart,metric}=ctx.state;
    notes.hidden = innerWidth>=1024 || chart!=="map" || ctx.dualMode || ctx.isLeg() || !["winner","margin","turnout","share","validVotes","runner"].includes(metric);
    if(notes.hidden)return;
    const close = metric==="winner" || metric==="margin";
    const value = close ? ctx.marginOf : ctx.listMetric;
    const rows = ctx.scoped().filter(d=>Number.isFinite(value(d)) && (!close || d.candidates.length>1))
      .sort((a,b)=>(value(a)-value(b))*(close?1:-1)).slice(0,5);
    if (!rows.length) { notes.hidden=true;return; }
    const max = Math.max(...rows.map(value)) || 1;
    const heading = close ? "競爭最接近" : {share:ctx.state.candidate+"得票率最高",turnout:"投票率最高",validVotes:"有效票最多",runner:"第二名得票率最高"}[metric];
    notes.innerHTML="<h3>"+ctx.esc(heading)+"</h3><p>"+(close?"前兩名差距 · 百分點":metric==="validVotes"?"有效票 · 票":"比率 · %")+"</p>";
    for(const row of rows) {
      const b=document.createElement("button");
      b.dataset.regionKey=ctx.keyOf(row);
      if (metric==="validVotes") b.dataset.unit="votes";
      b.title=ctx.areaName(row,true);
      b.innerHTML="<span>"+ctx.esc(ctx.areaName(row))+"</span><i></i><b>"+(metric==="validVotes"?ctx.fmt(value(row)):value(row).toFixed(2))+"</b>";
      b.style.setProperty("--v",100*value(row)/max+"%");
      b.style.setProperty("--party",ctx.color(ctx.listCandidate(row)?.party || row.candidates[0].party));
      b.onclick=()=>ctx.selectRegion(ctx.keyOf(row));
      notes.append(b);
    }
    const open=document.createElement("button");
    open.textContent="查看完整排名　↗";
    open.onclick=()=>{ctx.state.sort=close?"margin":"metric"; $("#sort").value=ctx.state.sort; if(!document.body.classList.contains("list-open"))$("#list-toggle").click();ctx.renderList();};
    notes.append(open);
    ctx.refreshLinkedMarks?.();
  }
  function presentInspector(scope) {
    const r = ctx.records[ctx.state.key], valid = ctx.valid(r) && !ctx.selectedMember;
    $("#inspection-context").hidden = !valid;
    $("#inspection-status").hidden = !valid;
    const scopeButton = $("#inspection-use-scope");
    const drillDown = valid && !ctx.isLeg() && r.town === "000" && !countyGroups();
    const hasTowns = drillDown && Object.values(ctx.records).some(row =>
      row.county === r.county && row.town !== "000" && ctx.valid(row));
    const anchor = innerWidth >= 1024 && hasTowns ? $("#inspection-status") : $("#inspection-compare");
    if (anchor.nextElementSibling !== scopeButton) anchor.after(scopeButton);
    scopeButton.hidden = innerWidth >= 1024 && drillDown && !hasTowns;
    if (!valid) return;
    $("#inspection-status").textContent = "固定查看　／　" + scope.area + " " + scope.count + " 個" + scope.unit + "範圍不變";
    const national = ctx.hasSharedBallot() ? ctx.records["00000/000"] : null;
    const delta = national && ctx.turnoutOf(r) !== null && ctx.turnoutOf(national) !== null
      ? ctx.turnoutOf(r) - ctx.turnoutOf(national) : null;
    $("#inspection-baseline").textContent = delta === null ? ctx.state.e.startsWith("partylist_") ? "政黨票數以當地有效票為分母" : "候選人票數以本選區有效票為分母" :
      "本地投票率 " + ctx.pct(ctx.turnoutOf(r)) + " · 較全國 " + ctx.sign(delta) + " 個百分點";
    $("#inspection-compare").textContent = ctx.state.pins.includes(ctx.state.key) ? "查看地區對照" : "＋ 加入對照";
    const county = !ctx.isLeg() && r.town === "000";
    $("#inspection-study").hidden = ctx.state.e !== "president";
    const neighboring = $('[data-study="spatial-open"]');
    neighboring.hidden = county || !ctx.scoped().some(row=>ctx.keyOf(row)===ctx.state.key ||
      (row.town==="000" && row.county===r.county));
    const keepLevel = countyGroups();
    $("#inspection-use-scope").textContent = county
      ? "只看"+ctx.areaName(r)+(keepLevel ? "（縣市層級）" : "轄內鄉鎮")
      : "將此地區設為分析範圍";
    $("#inspection-use-scope").disabled = keepLevel && !county;
    $("#inspection-use-scope").title = keepLevel && !county ? "目前 A/B 使用縣市，清除分組後可切換鄉鎮層級" : "";
    const sameParty = ctx.state.metric === "share" && ctx.state.candidate !== "柯文哲";
    const comparable = ctx.state.e==="president" && (["winner", "turnout", "margin"].includes(ctx.state.metric) || sameParty);
    $("#inspection-history").hidden = !comparable;
    $("#inspection-history").textContent = !county ? "查看所屬縣市歷史" : sameParty ? "查看同黨歷史得票率" : "查看歷史可比資料";
    $("#inspection-history-note").textContent = comparable && !county ? "將查看" + ctx.data.counties[r.county] + "；不推估鄉鎮跨年對應" : comparable ? sameParty
      ? "已核驗的縣市範圍；跨屆比較同黨候選人，並非同一人"
      : "歷史使用已核驗的縣市統計範圍與相同指標" :
        county ? "目前歷史入口未提供此指標的跨屆對照" : "此層級尚無已核驗的跨屆地理對應";
  }

  function extraReading() {
    const extra = $("#chart-guide-extra");
    extra.replaceChildren();
    if (!ctx.scoped().length) { extra.hidden = true; return; }
    const { chart, distribution } = ctx.state;
    if (chart === "ternary" && ctx.ternaryObservations?.length && innerWidth < 1024) {
      const details = document.createElement("details"), summary = document.createElement("summary");
      summary.textContent = "本圖觀察";
      details.append(summary);
      for (const observation of ctx.ternaryObservations) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = observation.label;
        button.onclick = () => ctx.selectRegion(observation.key);
        details.append(button);
      }
      extra.append(details);
    } else if (chart === "scatter" && distribution === "box") {
      extra.innerHTML = '<svg viewBox="0 0 180 28" width="180" height="28" aria-label="箱體為四分位區間，中央線是中位數，兩端為最小與最大值"><path d="M8 14H172M8 7V21M172 7V21M55 5H125V23H55ZM90 5V23" fill="none" stroke="currentColor"/></svg><span>箱體 Q1–Q3 · 箱內線為中位數 · 鬚為最小／最大值 · 地區等權</span>';
    } else if (chart === "scatter" && distribution === "scatter" && ctx.axes.size === "votes") {
      const dots = [...$("#scatter").querySelectorAll(".scatter-dot")];
      const largest = dots.reduce((a, b) => !a || b.__data__.r.total > a.__data__.r.total ? b : a, null);
      if (largest) {
        const max = largest.__data__.r.total, radius = +largest.getAttribute("r");
        const values = [10000, 100000, 1000000].filter(value => value <= max).slice(-2);
        if (values.length < 2) values.splice(0, values.length, max / 4, max);
        extra.innerHTML = '<span>點面積＝有效票</span><svg width="180" height="64" viewBox="0 0 180 64" role="img" aria-label="與散點圖同一比例的有效票圓面積">' +
          values.map((value, i) => {
            const r = radius * Math.sqrt(value / max), x = 42 + i * 90;
            return '<circle cx="' + x + '" cy="24" r="' + r + '" fill="none" stroke="currentColor"/><text x="' + x +
              '" y="59" text-anchor="middle" fill="currentColor" font-size="11">' + ctx.fmt(value) + '票</text>';
          }).join("") + "</svg>";
      }
    }
    if (extra.childElementCount && !extra.querySelector("details")) {
      const details=document.createElement("details"), summary=document.createElement("summary"), body=document.createElement("div");
      summary.textContent="圖形讀法"; body.className="chart-guide-method";
      body.append(...extra.childNodes); details.append(summary,body); extra.append(details);
    }
    extra.hidden = !extra.childElementCount;
  }
  ctx.presentDesktopExperience = () => {
    if (!ctx.data) return;
    const scope = describeScope(ctx), { chart, metric } = ctx.state;
    const election = ctx.CFG[ctx.state.e];
    document.body.dataset.bubbleLayout = chart === "bubble" ? ctx.chartOptions.bubbleLayout : "";
    document.body.classList.toggle("town-bubble-atlas",
      chart === "bubble" && ctx.chartOptions.bubbleLayout === "county" &&
      ctx.state.level === "town" && !ctx.state.county && !ctx.dualMode &&
      !ctx.chartOptions.bubbleParty && ctx.chartOptions.bubbleCompactView !== "rank" &&
      (!ctx.filterActive || ctx.state.brushed.length > 0));
    const partyBallot = ctx.state.e.startsWith("partylist_");
    if(!ctx.presentAtlasShell)document.title = ($(".atlas-study-page[open] h2") || $(".atlas-history-page[open] h2") || $("#view-title")).textContent + "｜臺灣選舉觀測";
    const seats = ctx.isLeg() && chart === "small";
    const unit = scope.unit;
    const {candidate,distribution} = ctx.state;
    const statisticalQuestion = {
      swarm: "各地前兩名的差距如何分布？",
      ecdf: candidate+"的得票率，有多少地區低於或等於指定值？",
      histogram: candidate+"的得票率集中在哪些區間？",
      box: candidate+"的得票率，在哪些縣市差異較大？",
      dumbbell: candidate+"與"+ctx.statsOther+"，各地相差多少？",
      scatter: ctx.labels[ctx.axes.x].split("（")[0]+"與"+ctx.labels[ctx.axes.y].split("（")[0]+"有何關聯？",
    };
    const mapQuestions = {
      winner: "各" + unit + "由誰領先？", runner: "各" + unit + "由誰排名第二？",
      share: ctx.state.candidate + "在哪些" + unit + "得票率較高？",
      difference: ctx.state.candidate + " − " + ctx.state.otherCandidate + "，各地差多少？",
      advantage: ctx.state.candidate + "在哪裡高於全國平均？",
      margin: "哪些" + unit + "的勝負最接近？", validVotes: "有效票集中在哪些" + unit + "？",
      turnout: "哪些" + unit + "投票率較高？", bivariate: ctx.state.candidate + "支持度與投票率如何交織？",
    };
    $("#chart-question").textContent = ctx.dualMode ? "地理與統計，並排讀取同一範圍" :
      seats ? "國會席次如何分布？" : chart === "map" ? mapQuestions[metric] || questions.map : chart === "hex" ? "每格一個" + unit + "，比較各地結果" : chart==="scatter" ? statisticalQuestion[distribution] || questions.scatter : questions[chart];
    if (innerWidth >= 1024) {
      const titles = {
        map: unit + " · " + (["share","advantage","bivariate"].includes(metric) ? candidate + " " : "") +
          (metric === "difference" ? candidate + " − " + ctx.state.otherCandidate :
            ({winner:"第一名政黨",runner:"第二名政黨",share:"得票率"}[metric] || ctx.metricDefinition().title)),
        hex: unit + " · 等權格網", bubble: unit + " · 有效票規模", ternary: "三方得票率",
        small: seats ? "立法委員席次" : "候選人得票率比較",
        scatter: $("#distribution-style").selectedOptions[0]?.textContent || "統計分布",
      };
      $("#chart-question").textContent = ctx.dualMode ? "地圖與" + titles[chart] : titles[chart];
    }
    $("#chart-guide-context").textContent = ctx.dualMode
      ? chart === "small" && innerWidth >= 1024 ? "共用範圍、選區與地圖縮放" : "共享選舉、分析範圍、查看地區 · 各側視角與顯示分別設定"
      : ctx.CFG[ctx.state.e].year + " " + ctx.CFG[ctx.state.e].title + " · " + scope.area + " " + scope.count + " 個" + scope.unit;
    let encoding = $("#metric-formula").textContent;
    if (chart === "map") encoding = ctx.mapEncoding === "symbols" ? "圓面積為有效票，位置表示地區" :
      ctx.mapEncoding === "margin" ? "顏色為各地第一名政黨；深淺為領先差距（百分點）" :
      metric === "difference" ? ctx.state.candidate + " − " + ctx.state.otherCandidate + " · 得票率差（百分點）" :
        (["share", "advantage", "bivariate"].includes(metric) ? ctx.state.candidate + " · " : "") + (mapReading[metric] || ctx.metricDefinition().title);
    const color = metric === "winner" ? "各地第一名政黨" : metric === "runner" ? "各地第二名政黨" :
      (["share", "advantage", "bivariate"].includes(metric) ? ctx.state.candidate + " " : "") + ctx.metricDefinition().title;
    if (chart === "hex") encoding = (ctx.chartOptions.hexLayout==="geo" && scope.unit!=="縣市"?"依縣市分組，非地理位置":arrangements[ctx.chartOptions.hexLayout]) + " · 顏色＝" + color;
    if (chart === "bubble") encoding = "圓面積＝有效票 · " + (ctx.chartOptions.bubbleParty ? "按各地第一名政黨分組" : arrangements[ctx.chartOptions.bubbleLayout]) + " · 顏色＝" + color;
    if (chart === "small" && !seats) encoding = (ctx.relativeMaps
      ? "共同色階 ±25 個百分點 · 地區得票率 − 圖首全國基準"
      : "共同色階 0–100% · 圖首為範圍內得票率") + " · ▾ 地區讀數 · 離島分幅比例不同" +
      (ctx.smallMaps.difference ? " · 差值圖為 " + ctx.smallMaps.a + " − " + ctx.smallMaps.b + "，零中心 ±50 個百分點" : "");
    if (chart === "scatter" && ctx.state.distribution !== "scatter")
      encoding = distributions[ctx.state.distribution] + " · 地區等權" +
        (["swarm","dumbbell"].includes(ctx.state.distribution) ? "" : " · " + ctx.state.candidate);
    if (chart === "ternary") encoding = "每點一" + scope.unit + (ctx.dualMode ? " · 越靠近頂點，該候選人占比越高" : " · ◆ 全臺基準 · 越靠近某頂點，該候選人的占比越高");
    if (seats) encoding = ctx.fullParliament ? "每點一席 · 顏色依當選時政黨，輪廓區分席次類別" : "區域類別 73 席 · 全院過半門檻 57 席，依完整 113 席計算";
    $("#chart-guide-encoding").textContent = ctx.dualMode ? "左側地圖與右側圖表使用相同地區集合，編碼見各側圖例" : encoding;
    $("#chart-guide-hint").textContent = chart === "scatter" && ctx.state.distribution === "histogram"
      ? "點選柱形會將該區間地區設為分析範圍"
      : seats ? "移到席次查看當選人；點選固定詳情" : "移到圖形查看讀數；點選地區固定詳情";
    if (!scope.count) {
      if (!scope.pending) $("#chart-question").textContent = "沒有符合條件的地區";
      $("#chart-guide-encoding").textContent = scope.pending ? "席次資料載入中" : "目前範圍沒有符合地區";
      $("#chart-guide-hint").textContent = scope.pending ? "" : "調整或清除條件後可重新顯示結果";
    }
    const heading=$("#chart-question");
    if (partyBallot) {
      heading.textContent=heading.textContent.replaceAll("候選人","政黨");
      encoding=encoding.replaceAll("候選人","政黨");
      if(!ctx.dualMode && scope.count) $("#chart-guide-encoding").textContent=encoding;
    }
    heading.setAttribute("aria-label",election.year+" "+election.title+" · "+heading.textContent);
    const controls = $("#primary-chart-controls");
    if (innerWidth>=1024 && !ctx.dualMode && chart==="bubble" && !ctx.isLeg()) {
      if(controls.parentElement!==$(".workspace-heading")) $(".map-toolbar").before(controls);
    } else if(controls.parentElement===$(".workspace-heading")) $(".workspace-heading").after(controls);
    workflow.present(scope, encoding, metric === "winner" ? "顏色＝第一名政黨；不表示領先多少" :
      metric === "difference" ? ctx.state.candidate+" − "+ctx.state.otherCandidate+" · 個百分點" :
      (["share","advantage","bivariate"].includes(metric) ? ctx.state.candidate + " · " : "") + (mapReading[metric] || ctx.metricDefinition().title));
    presentInspector(scope);
    const selected = ctx.records[ctx.state.key];
    const local = ctx.valid(selected) && ctx.hasSharedBallot();
    $("#detail-result").classList.toggle("local-ballot", local);
    if (local) {
      const n = ctx.national();
      const caption = $("#detail-result .result-caption span:last-child");
      if (caption) caption.textContent = "細線為全國得票率";
      ctx.$$("#detail-result .result-candidate").forEach((node, i)=>{
        const c = selected.candidates[i];
        const ref = n.candidates.find(r=>r.name === c?.name);
        if (!ref) return;
        const base = ref.votes/n.total*100, difference = c.votes/selected.total*100 - base;
        node.style.setProperty("--reference",base+"%");
        let delta = node.querySelector(".result-difference");
        if (!delta) {
          delta = document.createElement("span");
          delta.className = "result-difference";
          node.querySelector(".result-meta").append(delta);
        }
        delta.textContent = "全國 "+ctx.pct(base)+"　"+ctx.sign(difference)+" 個百分點";
        node.querySelector(".result-name").title = c.party + (c.runningMate ? " · 副總統 "+c.runningMate : "");
      });
    }
    presentNotes();
    $("#map-host").classList.toggle("seats-overview",seats && ctx.fullParliament);
    if(chart==="map" && ["winner","runner"].includes(metric) && ctx.mapEncoding==="area"){
      $("#metric-formula").textContent = (metric==="winner" ? "顏色表示第一名政黨，與領先幅度無關" : "顏色表示第二名政黨") + (ctx.state.cartography.insets === "true-position" ? "　·　同一比例顯示本島與離島" : "　·　離島分幅比例不同");
    }
    if (!$("#conditions").hidden) preview();
    if (!ctx.renderingUI || chart==="map" || !scope.count) ctx.syncChartReadout();
  };
  ctx.syncChartReadout = () => {
    const {chart}=ctx.state;
    extraReading();
    const count = $("#ternary-view-count"), svg = $("#scatter");
    if (chart === "ternary" && +svg.dataset.totalCount) {
      count.textContent = count.textContent.split(" · ")[0];
      const hidden = +svg.dataset.totalCount - +svg.dataset.visibleCount;
      if (hidden > 0) count.textContent += " · " + hidden + " 地區位於畫面外";
    }
    const small = $("#small-view-tab");
    if (small) small.title = "以共同色階並列比較候選人，並可開啟差值面板";
  };
  if (ctx.data) { ctx.presentDesktopExperience(); ctx.scheduleCanvasReflow(); }
}
