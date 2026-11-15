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
  const actions = $("#filter-apply").parentElement;
  actions.before($("#filter-sentence"), $("#filter-preview"));
  actions.insertAdjacentHTML("beforeend", '<button id="filter-highlight" type="button">僅高亮</button>');
  $("#filter-highlight").onclick = () => ctx.applyConditionInputs("highlight");
  $("#filter-apply").textContent = "設為分析範圍";
  $("#filter-apply").onclick = () => ctx.applyConditionInputs(["intersection", "union"].includes($("#filter-mode").value) ? $("#filter-mode").value : "replace");
  $("#filter-logic option[value=and]").textContent = "同時滿足全部條件";
  $("#filter-logic option[value=or]").textContent = "滿足任一條件";

  return {
    present(scope, encoding, mapEncoding) {
      $("#research-summary").textContent = "分析工具";
      if (ctx.state.chart === "scatter" && !ctx.dualMode) {
        if (legend.parentElement !== $("#chart-legend-slot")) $("#chart-legend-slot").append(legend);
      } else if (ctx.state.chart !== "bubble" && legend.parentElement === $("#chart-legend-slot")) legendHome.after(legend);
      const n = ctx.national();
      $("#national-baseline-values").textContent = ctx.isLeg()
        ? "2024 立法委員選舉 · 區域與全院席次分開統計"
        : n.candidates.map((c) => c.name + " " + ctx.pct(c.votes / n.total * 100)).join("　");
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
        candidates.push(["這些地區在地圖上哪裡？ →", () => $("#dual-view").click()]);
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
