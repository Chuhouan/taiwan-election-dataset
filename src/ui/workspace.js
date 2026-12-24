export const distributionViews = [
  ["swarm", "蜂群圖", "M2 8h.1M5 6h.1M5 10h.1M8 4h.1M8 8h.1M8 12h.1M11 6h.1M11 10h.1M14 8h.1"],
  ["scatter", "散點圖", "M2 2v12h12M5 11h.1M7 7h.1M10 9h.1M12 5h.1M13 3h.1"],
  ["histogram", "直方圖", "M2 13h12M3 12V8h3v4m0 0V4h3v8m0 0V6h3v6"],
  ["ecdf", "累積分布", "M2 2v12h12M3 12h3V9h3V6h2V3h3"],
  ["box", "箱線圖", "M2 6v4m0-2h3m0-4h6v8H5zm3 0v8m3-4h3m0-2v4"],
  ["dumbbell", "啞鈴圖", "M4 8h8M4 8a1.8 1.8 0 1 1-3.6 0A1.8 1.8 0 0 1 4 8Zm11.6 0a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0Z"],
];

export function canShowDistribution(ctx, mode) {
  return ctx.canShow("scatter") && (ctx.hasSharedBallot() || mode === "scatter" ||
    (ctx.catalogElection?.() ? ctx.canUseMetric("margin") && ["swarm", "histogram", "ecdf"].includes(mode) : mode === "swarm"));
}

function installDivider(ctx, host) {
  const grip = document.createElement("div");
  grip.id = "chart-divider";
  grip.title = "拖曳調整分欄 · 雙擊回到各半";
  grip.setAttribute("role","separator");
  grip.setAttribute("aria-orientation","vertical");
  grip.setAttribute("aria-label","調整地圖與圖表寬度");
  host.append(grip);
  let drag;
  function commit(split) {
    if (ctx.dualSplit === split) return;
    ctx.dualSplit = split;
    ctx.resizeDual();
  }
  grip.onpointerdown = event => {
    if (event.button !== 0 || drag) return;
    event.stopPropagation();
    grip.setPointerCapture(event.pointerId);
    drag = { x:event.clientX, width:host.parentElement.clientWidth, start:ctx.dualSplit, next:ctx.dualSplit };
  };
  grip.onpointermove = event => {
    if (!drag) return;
    const proposed = Math.round(drag.start + (event.clientX-drag.x)*100/drag.width);
    const next = Math.max(40,Math.min(60,proposed));
    if (next === drag.next) return;
    drag.next = next;
    grip.style.transform = "translateX(" + ((next-drag.start)*drag.width/100) + "px)";
    grip.dataset.ratio = next + " / " + (100-next);
  };
  function end(apply) {
    if (!drag) return;
    const { next } = drag;
    drag = null;
    delete grip.dataset.ratio;
    grip.style.removeProperty("transform");
    if (apply) commit(next);
  }
  grip.onpointerup = () => end(true);
  grip.onlostpointercapture = () => end(false);
  grip.ondblclick = () => commit(50);
}

export function installWorkspace(ctx) {
  const $ = ctx.$;
  const host = $("#map-host"),
    pane = $("#chart-pane"),
    toolbar = $(".map-toolbar"),
    metrics = $(".map-metrics"),
    metricsHome = document.createComment("map-metrics-home");
  metrics.before(metricsHome);
  host.insertAdjacentHTML(
    "afterbegin",
    '<header id="left-pane-head" class="pane-head" hidden><div class="pane-title-row"><strong>地理分布</strong><div id="left-pane-focus"></div></div><div id="left-pane-tools"></div></header>',
  );
  pane.insertAdjacentHTML(
    "afterbegin",
    '<header id="right-pane-head" class="pane-head" hidden><div class="pane-title-row"><select id="pane-chart-type" aria-label="右側圖表"><option value="ternary">三方競爭</option><option value="hex">等格圖</option><option value="bubble">票數規模</option><option value="small">並列比較</option><option value="scatter">分布分析</option></select><div id="right-pane-tools"></div></div><div id="right-pane-controls"></div></header>',
  );
  const paneChart = $("#pane-chart-type");
  const splitDistributions = distributionViews.map(([mode, label]) => {
    const option = new Option(label, "distribution:" + mode);
    option.dataset.distribution = mode;
    option.hidden = option.disabled = true;
    return option;
  });
  paneChart.append(...splitDistributions);
  paneChart.onchange = (event) => {
    const option = event.target.selectedOptions[0];
    const mode = option.dataset.distribution;
    ctx.selectChart(mode ? "scatter" : option.value, null, mode);
  };
  pane.insertAdjacentHTML(
    "beforeend",
    '<div id="ternary-navigation" class="ternary-navigation" role="group" aria-label="三方圖縮放" title="拖曳平移 · Ctrl＋滾輪縮放" hidden><span>拖曳平移 · Ctrl＋滾輪縮放</span><button type="button" data-ternary-nav="out" aria-label="縮小三方圖">−</button><button type="button" data-ternary-nav="in" aria-label="放大三方圖">＋</button><button type="button" data-ternary-nav="reset" aria-label="重設三方圖視角">⌂</button></div>',
  );
  for (const button of ctx.$$("[data-ternary-nav]"))
    button.onclick = () => ctx.ternaryZoomAction?.(button.dataset.ternaryNav);
  const split = $("#dual-controls label:first-child");
  $(".workspace-actions").prepend(split);
  split.classList.add("workspace-split");
  installDivider(ctx,host);
  const nodes = [
    $(".map-toolbar .segmented.small"),
    $("#dual-metric-label"),
    $("#dual-candidate"),
    $("#dual-other-label"),
    $("#dual-map-focus"),
    $("#dual-chart-focus"),
    $("#labels-toggle"),
  ];
  const homes = nodes.map((node) => {
    const marker = document.createComment("control-home");
    node.before(marker);
    return marker;
  });
  const chartControls = ["chart-options", "distribution-filter", "axes-control",
    "stat-template-controls", "relative-control", "seat-mode-control", "swarm-neutral-label"]
    .map((id) => $("#" + id)).filter(Boolean);
  const chartHomes = chartControls.map((node) => {
    const marker = document.createComment("chart-control-home");
    node.before(marker);
    return marker;
  });
  const axisControls = ["y","x"].map(axis=>$("#axis-"+axis)?.closest("label")).filter(Boolean);
  ctx.presentPaneLayout = () => {
    const dual = ctx.dualMode;
    if (!dual && ctx.state.chart === "map") {
      if (metrics.parentElement !== toolbar) toolbar.prepend(metrics);
    } else if (metrics.previousSibling !== metricsHome) metricsHome.after(metrics);
    chartControls.forEach((node, i) => {
      if (dual) {
        if (node.parentElement !== $("#right-pane-controls"))
          $("#right-pane-controls").append(node);
      } else if (ctx.primaryChartControls) {
        if (node.parentElement !== ctx.primaryChartControls) ctx.primaryChartControls.append(node);
      } else if (node.previousSibling !== chartHomes[i]) chartHomes[i].after(node);
    });
    $("#left-pane-head").hidden = !dual || ctx.dualFocus === "chart";
    $("#right-pane-head").hidden = !dual || ctx.dualFocus === "map";
    split.hidden = !dual;
    nodes.forEach((node, i) => {
      if (dual) {
        const target = $(i === 5 ? "#right-pane-tools" : i === 4 ? "#left-pane-focus" : "#left-pane-tools");
        if (node.parentElement !== target) target.append(node);
      } else if (node.id==="labels-toggle" && ctx.flatChartTabs?.matches && ctx.state.chart==="map" && document.documentElement.dataset.page==="explore"){
        const tools=$(".map-controls");
        if(node.parentElement!==tools) tools.prepend(node);
      } else if (node.previousSibling !== homes[i]) homes[i].after(node);
    });
    const flat = !!ctx.flatChartTabs?.matches;
    const onPlot=flat && !dual && ctx.state.chart==="scatter" && ctx.state.distribution==="scatter" && !$("#axes-control")?.hidden;
    const axisParent=onPlot ? $("#chart-pane") : $("#axes-control");
    for(const control of axisControls){
      control.classList.toggle("plot-axis-select",onPlot);
      const axis=control.querySelector("select").id.slice(-1);
      const caption=axis.toUpperCase()+"軸"+(onPlot && ctx.scatterSettings[axis+"Scale"]==="log" ? " · 對數" : "");
      if(control.firstChild.textContent!==caption)control.firstChild.textContent=caption;
      if (axisParent && control.parentElement!==axisParent) axisParent.prepend(control);
    }
    paneChart.value = flat && ctx.state.chart === "scatter"
      ? "distribution:" + ctx.state.distribution
      : ctx.state.chart;
    if (dual) {
      const workspace = $(".map-workspace"),
        top = ctx.goToProductMode ? 12 : $(".workspace-heading").getBoundingClientRect().bottom -
          workspace.getBoundingClientRect().top + 12;
      workspace.style.setProperty("--pane-head-top", top + "px");
    }
  };
  const eyebrow = $(".workspace-heading .eyebrow");
  eyebrow.className = "view-title";
  eyebrow.id = "view-title";
  const scope = $("#scope-summary");
  scope.classList.add("scope-context");
  const chartNames = {
    map: "地理分布",
    hex: "等權格網",
    bubble: "票數規模",
    ternary: "三方競爭",
    small: "候選人比較",
    scatter: "統計分布",
  };
  // Keep the route-compatible select as the data input; expose direct view switches.
  const old = $("#density-label"),
    mode = $("#density-mode"),
    modes = document.createElement("div");
  modes.id = "density-label";
  modes.className = "ternary-mode-controls";
  const group = document.createElement("div");
  group.className = "view-modes";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "三方圖表示方式");
  for (const [value, label] of [
    ["points", "散點"],
    ["contour", "輪廓"],
    ["hexbin", "分箱"],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.ternaryMode = value;
    button.textContent = label;
    button.onclick = () => {
      ctx.chartOptions.densityMode = value;
      ctx.chartOptions.density = value === "contour";
      ctx.updateUI();
    };
    group.append(button);
  }
  mode.hidden = true;
  modes.append(group, mode);
  old.replaceWith(modes);
  // Ternary primary controls answer view / focus. Appearance belongs to its settings dialog.
  const settings = $("#ternary-settings-form .scatter-settings-checks");
  for (const id of ["ternary-color-label", "ternary-size-label"])
    settings.append($("#" + id));
  $("#ternary-settings-open").textContent = "顯示設定";
  const metric = $("#metric-mode");
  const basic = document.createElement("optgroup");
  basic.label = "常用 · 勝負與得票";
  const secondary = document.createElement("optgroup");
  secondary.label = "比較 · 差值與規模";
  const advanced = document.createElement("optgroup");
  advanced.label = "進階研究";
  for (const option of [...metric.options])
    (["bivariate", "enp", "concentration"].includes(option.value)
      ? advanced
      : ["winner","margin","share","turnout"].includes(option.value) ? basic : secondary
    ).append(option);
  metric.append(basic,secondary,advanced);
  const menu = $(".research-menu-items");
  for (const [label, ids] of [
    ["篩選與比較", ["conditions-open", "groups-open", "dual-view"]],
    ["選票分析", ["contribution-open", "vote-seat-open"]],
    ["研究問題", ["scale-open", "spatial-open"]],
    ["製圖", ["cartography-open"]],
  ]) {
    const section = document.createElement("div");
    section.className = "research-section";
    section.dataset.researchSection = label;
    if (label === "研究問題") section.dataset.researchQuestions = "";
    const title = document.createElement("strong");
    title.textContent = label;
    section.append(title);
    for (const id of ids) {
      const el = $("#" + id);
      if (el) section.append(el);
    }
    menu.append(section);
  }
  // A newly loaded tool takes the placeholder's exact place in the organized menu.
  ctx.presentWorkspace = () => {
    ctx.presentPaneLayout();
    ctx.presentBubbleWorkspace?.();
    $("#ternary-navigation").hidden =
      ctx.state.chart !== "ternary" ||
      ctx.state.brushEnabled ||
      (ctx.dualMode && ctx.dualFocus === "map");
    if(!ctx.goToProductMode) ctx.refreshLinkedMarks?.();
    $("#view-title").textContent =
      ctx.isLeg() && ctx.state.chart === "small"
        ? ctx.fullParliament ? "完整國會 113 席" : "區域 73 席"
        : chartNames[ctx.state.chart];
    document.body.dataset.statisticalCanvas = [
      "ternary",
      "small",
      "scatter",
    ].includes(ctx.state.chart)
      ? "true"
      : "false";
    ctx.presentStage?.();
    for (const button of ctx.$$("[data-ternary-mode]")) {
      const active =
        button.dataset.ternaryMode === ctx.chartOptions.densityMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    for (const [id, label] of [
      ["spatial-open", "研究問題"],
      ["scale-open", "研究問題"],
      ["vote-seat-open", "選票分析"],
    ]) {
      const button = $("#" + id),
        section = [...menu.querySelectorAll(".research-section")].find(
          (s) => s.dataset.researchSection === label,
        );
      if (button && section && button.parentElement !== section)
        section.append(button);
    }
  };
  ctx.presentWorkspace();
}
