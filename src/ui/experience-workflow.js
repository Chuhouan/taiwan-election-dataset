/** Reuses the existing controls and route actions; changes their hierarchy, not their meaning. */
export function installExperienceWorkflow(ctx) {
  const $ = ctx.$;
  const shell = document.createElement("section");
  shell.className = "workspace-context";
  shell.setAttribute("aria-label", "分析任務與選舉");
  $(".app-header").after(shell);
  shell.append($(".atlas-modes"), $(".toolbar"), $(".atlas-mode-tools"));
  const mapNames = {territory:"第一名",support:"支持度",difference:"領先差",scale:"票數規模",bivariate:"雙指標"};
  for (const button of ctx.$$("[data-map-mode]")) button.textContent = mapNames[button.dataset.mapMode];
  const menu = $(".workspace-more > div");
  for (const id of ["copy-link", "copy-summary"]) menu.append($("#" + id));
  $(".workspace-more > summary").textContent = "顯示與分享";
  $("#research-summary").textContent = "分析工具";
  $(".workspace-actions").insertBefore($("#compare-open"), $(".workspace-more"));
  const baseline = document.createElement("details");
  baseline.id = "national-baseline";
  baseline.innerHTML = '<summary><b>全國基準</b><span id="national-baseline-values"></span><small>展開結果</small></summary>';
  $(".analysis-state-tools").prepend(baseline);
  baseline.append($(".scoreboard"));
  baseline.ontoggle = () => {
    baseline.querySelector("summary small").textContent = baseline.open ? "收起結果" : "展開結果";
    ctx.scheduleCanvasReflow();
  };
  document.addEventListener("pointerdown", (event) => {
    if (baseline.open && !baseline.contains(event.target)) baseline.open = false;
  });
  $(".workspace-heading").insertAdjacentHTML("beforeend", '<div id="context-next" class="context-next" hidden><span>換個角度</span></div>');
  $(".map-toolbar").insertAdjacentHTML("afterend", '<div id="primary-chart-controls"></div><div id="chart-legend-slot"></div>');
  ctx.primaryChartControls = $("#primary-chart-controls");
  const tabs = $(".map-toolbar .view-switch").parentElement;
  const legendSlot = $("#chart-legend-slot");
  $(".workspace-heading > div:first-child").append(legendSlot);
  tabs.classList.add("atlas-tabs");
  const actions = $(".workspace-actions");
  shell.append(tabs,actions);
  const desktop = matchMedia("(min-width: 1024px)");
  const picker = document.createElement("details");
  picker.className = "chart-picker";
  picker.innerHTML = '<summary>圖表 <b></b></summary>';
  function positionPicker() {
    if (desktop.matches) {
      shell.prepend(picker);
      picker.append(tabs);
    } else {
      picker.replaceWith(tabs);
    }
  }
  positionPicker();
  desktop.addEventListener("change", positionPicker);
  tabs.addEventListener("click", event => {
    if (event.target.closest("button")) picker.open = false;
  });
  document.addEventListener("pointerdown", event => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  actions.prepend($("#conditions-open"));
  actions.append($(".research-menu"));
  $("#compare-open").before($("#copy-link"));
  const research = $('[data-research-section="篩選與比較"]');
  const positionActions = () => {
    $("#copy-link").textContent = desktop.matches ? "複製分析連結" : "分享";
    $(".workspace-more > summary").textContent = desktop.matches ? "顯示與分享" : "顯示設定";
    if (desktop.matches) {
      research.querySelector("strong").after($("#conditions-open"), $("#compare-open"));
      menu.prepend($("#copy-link"));
    } else {
      actions.prepend($("#conditions-open"));
      $(".workspace-more").before($("#copy-link"), $("#compare-open"));
    }
  };
  positionActions();
  desktop.addEventListener("change", positionActions);
  $("#copy-link").title = "複製目前視圖連結";
  $("#conditions-open").textContent = "篩選";
  $("#groups-open").textContent = "A/B 分組";
  $(".workspace-heading").append($(".map-toolbar"));
  $(".map-toolbar").prepend($(".metric-selector"),$("#candidate-filter"));
  $("#region-results").before($("#context-next"));
  const resetArea=document.createElement("button");
  resetArea.id="restore-area";
  resetArea.type="button";
  resetArea.textContent="返回全臺";
  resetArea.onclick=()=>{
    ctx.saveRange();
    ctx.state.county="";
    ctx.state.brushed=[];
    if(ctx.hasConditions()) ctx.applyConditions(false);
    ctx.updateUI();
  };
  const undo = document.createElement("button");
  undo.type="button"; undo.id="undo-range"; undo.textContent="↶ 復原範圍";
  undo.onclick=ctx.undoRange;
  $("#scope-summary").after(resetArea,undo);
  const legendHome = document.createComment("experience-legend-home"), legend = $("#legend");
  legend.before(legendHome);
  ctx.presentPaneLayout();
  $("#left-pane-head").insertAdjacentHTML("beforeend", '<p id="dual-left-encoding" class="dual-encoding"></p>');
  $("#right-pane-head").insertAdjacentHTML("beforeend", '<p id="dual-right-encoding" class="dual-encoding"></p>');

  // An optional second condition group should not look like a required second form.
  const advanced = document.createElement("details");
  advanced.className = "condition-advanced";
  advanced.innerHTML = '<summary>組合第二組條件</summary>';
  $(".filter-group2").before(advanced);
  advanced.append($(".filter-group2"));
  const relation = $("#filter-mode").closest("label");
  const setActions = document.createElement("details");
  setActions.className = "condition-advanced";
  setActions.innerHTML = '<summary>與原選取集合組合</summary>';
  relation.before(setActions);
  setActions.append(relation, relation.nextElementSibling?.matches("p") ? relation.nextElementSibling : document.createTextNode(""));
  $("#filter-summary").before($("#filter-preview"));
  $("#filter-preview").before(Object.assign(document.createElement("p"), { id: "filter-sentence" }));
  const applyRow = $("#filter-apply").parentElement;
  applyRow.before($("#filter-sentence"), $("#filter-preview"));
  applyRow.insertAdjacentHTML("beforeend", '<button id="filter-highlight" type="button">僅高亮</button>');
  $("#filter-highlight").onclick = () => ctx.applyConditionInputs("highlight");
  $("#filter-apply").textContent = "設為分析範圍";
  $("#filter-apply").onclick = () => ctx.applyConditionInputs(["intersection", "union"].includes($("#filter-mode").value) ? $("#filter-mode").value : "replace");
  $("#filter-logic option[value=and]").textContent = "同時滿足全部條件";
  $("#filter-logic option[value=or]").textContent = "滿足任一條件";

  return {
    present(scope, encoding, mapEncoding) {
      resetArea.hidden = !ctx.state.county;
      undo.hidden = !ctx.previousRange || ctx.previousRange.e!==ctx.state.e || ctx.isLeg();
      $("#research-summary").textContent = "分析工具";
      const {chart} = ctx.state;
      picker.querySelector("b").textContent = tabs.querySelector('[data-chart="'+chart+'"]').textContent.trim();
      $(".metric-selector").hidden = ctx.dualMode || !["map","hex","bubble"].includes(chart);
      const inline = chart==="map" && ["winner","runner"].includes(ctx.state.metric) && ctx.mapEncoding==="area";
      if(inline && legendSlot.parentElement!==$(".workspace-heading > div:first-child")) $(".workspace-heading > div:first-child").append(legendSlot);
      if(!inline && legendSlot.parentElement!==$(".map-workspace")) $("#primary-chart-controls").after(legendSlot);
      if ((["scatter","map","hex","ternary"].includes(chart) || (chart==="small" && !ctx.isLeg())) && !ctx.dualMode) {
        if (legend.parentElement !== $("#chart-legend-slot")) $("#chart-legend-slot").append(legend);
      } else if (ctx.state.chart !== "bubble" && legend.parentElement === $("#chart-legend-slot")) legendHome.after(legend);
      const n = ctx.national();
      $("#national-baseline-values").textContent = ctx.isLeg()
        ? "2024 立法委員選舉 · 區域與全院席次分開統計"
        : n.candidates.map((c) => c.name + " " + (ctx.hasSharedBallot() ? ctx.pct(c.votes / n.total * 100) : c.votes + " 縣市")).join("　");
      $("#dual-left-encoding").textContent = ctx.dualMode ? mapEncoding : "";
      $("#dual-right-encoding").textContent = ctx.dualMode ? encoding : "";
      const next = $("#context-next");
      next.replaceChildren();
      const r = ctx.records[ctx.state.key];
      const candidates = [];
      if (ctx.valid(r)) {
        candidates.push(["查看" + ctx.areaName(r) + "結果 ↓", () => {
          $("#region-results").scrollIntoView({ behavior: "smooth", block: "start" });
        }]);
        candidates.push(["與其他地區比較 ↗", () => $("#inspection-compare").click()]);
      } else if (ctx.state.chart === "map") {
        candidates.push(["各地票數規模差多少？ →", () => $('button[data-chart="bubble"]').click()]);
      } else if (ctx.state.chart === "hex" && !ctx.dualMode) {
        candidates.push(["這些地區在地圖上哪裡？ →", () => ($("#dual-view").disabled ? $('button[data-chart="map"]') : $("#dual-view")).click()]);
      }
      next.hidden = !candidates.length;
      if (candidates.length) {
        const label = document.createElement("span"); label.textContent = "繼續探索"; next.append(label);
        for (const [text, action] of candidates.slice(0, 2)) {
          const button = document.createElement("button"); button.type = "button"; button.textContent = text; button.onclick = action; next.append(button);
        }
      }
      // Open pre-existing combined conditions when restoring a link containing group two.
      if (Object.values(ctx.filterSpec2).slice(0, 3).some((v) => v !== "")) advanced.open = true;
      $("#filter-apply").title = $("#filter-mode").value === "intersection" ? "使用原選取與條件結果的交集" :
        $("#filter-mode").value === "union" ? "使用原選取與條件結果的聯集" : "以符合條件的地區重新計算票數與比率";
      $("#filter-highlight").title = "保留所有地區與合計，只強調符合條件的地區";
    },
  };
}
