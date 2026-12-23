import { mapStyles, available } from "../geography/finishes.js";
import { canShowDistribution } from "./workspace.js";

/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    presentControls,
    chartKeyboardItems,
    updateChartTabStops,
  });
  for (const [key, name] of Object.entries(ctx.EXTRA_METRICS))
    ctx
      .$(".map-metrics")
      .insertAdjacentHTML(
        "beforeend",
        '<button data-metric="' + key + '" hidden>' + name.title + "</button>",
      );
  // One metric selector replaces the repeated pill wall; only compatible options are enabled.
  ctx
    .$(".map-metrics")
    .insertAdjacentHTML(
      "afterbegin",
      '<label class="metric-selector">地圖指標<select id="metric-mode" aria-label="地圖指標"></select></label>',
    );
  ctx.$("#metric-mode").innerHTML = ctx
    .$$("button[data-metric]")
    .map(
      (b) =>
        '<option value="' +
        b.dataset.metric +
        '">' +
        b.textContent +
        "</option>",
    )
    .join("");
  ctx
    .$(".map-metrics")
    .insertAdjacentHTML(
      "afterbegin",
      '<div class="map-modes" role="group" aria-label="地圖模式">' +
        [
          ["territory", "版圖"],
          ["support", "支持度"],
          ["difference", "差值"],
          ["scale", "規模"],
          ["bivariate", "雙變量"],
        ]
          .map(
            ([mode, label]) =>
              '<button data-map-mode="' + mode + '">' + label + "</button>",
          )
          .join("") +
        '</div><button id="metric-more" aria-expanded="false">細參數…</button><div id="metric-popover" hidden></div>',
    );
  ctx.$$(".map-modes button").forEach((b) => {
    b.onclick = () => ctx.setMapMode(b.dataset.mapMode);
  });
  ctx.$("#metric-more").onclick = () => {
    const pop = ctx.$("#metric-popover");
    pop.hidden = !pop.hidden;
    ctx.$("#metric-more").setAttribute("aria-expanded", String(!pop.hidden));
  };
  ctx.mapModeOf = (metric) =>
    metric === "share"
      ? "support"
      : ["difference", "advantage", "swing"].includes(metric)
        ? "difference"
        : metric === "validVotes"
          ? "scale"
          : metric === "bivariate"
            ? "bivariate"
            : "territory";
  ctx.setMapMode = (mode) => {
    ctx.state.metric = {
      territory: "winner",
      support: "share",
      difference: "difference",
      scale: "validVotes",
      bivariate: "bivariate",
    }[mode];
    ctx.state.sort = "metric";
    ctx.mapEncoding = mode === "scale" ? "symbols" : "area";
    ctx.updateUI();
  };
  ctx.$("#metric-popover").append(ctx.$("#candidate-filter"));
  ctx
    .$("#candidate-filter")
    .insertAdjacentHTML(
      "beforeend",
      '<span id="metric-other-label" hidden>− <select id="metric-other" aria-label="比較候選人B"><option>侯友宜</option><option>賴清德</option><option>柯文哲</option></select></span>',
    );
  ctx.$("#metric-other").onchange = (ev) => {
    if(ev.target.value===ctx.state.candidate)ctx.state.candidate=ctx.state.otherCandidate;
    ctx.state.otherCandidate = ev.target.value;
    ctx.updateUI();
  };
  ctx
    .$(".workspace-actions")
    .insertAdjacentHTML(
      "afterbegin",
      '<details class="research-menu"><summary id="research-summary">研究工具</summary><div class="research-menu-items" role="group" aria-label="研究工具"></div></details>',
    );
  ctx.researchMenu = ctx.$(".research-menu");
  ctx.researchItems = ctx.$(".research-menu-items");
  for (const id of [
    "dual-view",
    "conditions-open",
    "groups-open",
    "contribution-open",
  ])
    ctx.researchItems.append(ctx.$("#" + id));
  ctx.researchItems.addEventListener("click", (ev) => {
    if (ev.target.closest("button")) ctx.researchMenu.open = false;
  });
  ctx.$("#metric-mode").onchange = (ev) => {
    const art=ev.target.value.startsWith("art-");
    ctx.mapEncoding=art ? ev.target.value.slice(4) : "area";
    ctx.state.metric = art ? "winner" : ev.target.value;
    ctx.state.sort = "metric";
    ctx.updateUI();
  };
  ctx.presentationChart = "";
  function presentControls() {
    if (ctx.data) {
      if (
        !ctx.routeApplying &&
        ((ctx.presentationChart && ctx.presentationChart !== ctx.state.chart) ||
          (!ctx.presentationChart && !ctx.initialRoute.has("detail")))
      )
        document.body.classList.toggle(
          "detail-closed",
          !ctx.state.key || (ctx.atlasDesktop?.matches && (ctx.state.chart==="map" || !!ctx.presentationChart)),
        );
      ctx.presentationChart = ctx.state.chart;
      document.body.classList.toggle(
        "chart-detail-overlay",
        ctx.state.chart !== "map",
      );
      ctx
        .$("#detail-toggle")
        .setAttribute(
          "aria-expanded",
          !document.body.classList.contains("detail-closed"),
        );
    }
    document.body.classList.toggle(
      "comparison-open",
      ctx.state.drawer === "compare",
    );
    if (ctx.state.chart === "map") {
      for (const id of [
        "axes-control",
        "chart-options",
        "stat-template-controls",
        "relative-control",
        "swarm-neutral-label",
      ])
        ctx.$("#" + id).hidden = true;
    }
    ctx.$("#metric-mode").value = ctx.state.chart==="map" && mapStyles[ctx.mapEncoding] ? "art-"+ctx.mapEncoding : ctx.state.metric;
    if (!ctx.modesMigrated) {
      ctx.modesMigrated = true;
      const pop = ctx.$("#metric-popover");
      pop.prepend(ctx.$(".metric-selector"));
    }
    const activeMode = ctx.mapModeOf(ctx.state.metric);
    for (const button of ctx.$$(".map-modes button")) {
      const active = button.dataset.mapMode === activeMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    ctx.$("#metric-other-label").hidden = ctx.state.metric !== "difference";
    ctx.$("#metric-other").value = ctx.state.otherCandidate || "侯友宜";
    for (const option of ctx.$("#metric-mode").options)
      option.hidden = option.disabled = option.value.startsWith("art-") ? ctx.state.chart!=="map" || !available(ctx,option.value.slice(4)) : ctx.$('button[data-metric="' + option.value + '"]').disabled;
    for (const section of ctx.$$("#metric-mode optgroup"))
      section.hidden = [...section.children].every(option => option.hidden);
    const flat = !!ctx.flatChartTabs?.matches;
    for (const option of ctx.$("#pane-chart-type").options) {
      const mode = option.dataset.distribution;
      option.hidden = option.disabled = mode
        ? !flat || !canShowDistribution(ctx, mode)
        : !ctx.canShow(option.value) || (flat && option.value === "scatter");
    }
    for(const button of ctx.$$("[data-map-mode]")) {
      const metric={support:"share",difference:"difference",bivariate:"bivariate",scale:"validVotes",territory:"winner"}[button.dataset.mapMode];
      button.disabled=!ctx.canUseMetric(metric);
      if(button.classList.contains("active") && ctx.state.metric!==metric && !["advantage","swing"].includes(ctx.state.metric)) {
        button.classList.remove("active");button.setAttribute("aria-pressed","false");
      }
    }
    ctx.$("#contribution-open").disabled = ctx.state.e !== "president";
    ctx.$("#spatial-open").disabled = ctx.state.e !== "president";
    ctx.$("#scale-open").disabled = ctx.state.e !== "president";
    ctx.$("#vote-seat-open").disabled = !ctx.isLeg();
    ctx.$("#groups-open").disabled = !ctx.canFilter();
    for (const button of ctx.$$(".research-menu-items button")) button.hidden = button.disabled;
    for (const section of ctx.$$(".research-section")) section.hidden = !section.querySelector("button:not([hidden])");
    ctx.$("#village-open").hidden =
      ctx.CFG[ctx.state.e].history || !ctx.state.key || (ctx.isLeg() && ctx.rec()?.town !== "000");
    ctx.$("#contribution-open").title = ctx.isLeg()
      ? "票源分析目前適用總統選舉"
      : "分析候選人的票源、淨領先與地區優勢";
    ctx.$("#research-summary").textContent = ctx.dualMode
      ? "研究工具 · 雙視圖"
      : "研究工具";
    if (!ctx.goToProductMode || ctx.state.chart==="map" || (ctx.filterActive && !ctx.state.brushed.length)) ctx.updateGroupMarks();
  }

  // A chart is one tab stop; arrow keys move between its visible regions or seats.
  function chartKeyboardItems(svg) {
    return [...svg.querySelectorAll('[role="button"][tabindex]')].filter(
      (el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(el).visibility !== "hidden"
        );
      },
    );
  }
  function updateChartTabStops() {
    for (const svg of ctx.$$("#map,#scatter,#village-map,#spatial-chart")) {
      if (svg.hidden || svg.getAttribute("hidden") !== null || !svg.getClientRects().length) continue;
      svg.setAttribute(
        "aria-description",
        "使用方向鍵瀏覽地區，按 Enter 選取，Home 和 End 移至首尾。",
      );
      // All unit-chart marks are in the viewport. Avoid a bounding-box
      // read on each disk/grid cell just to set one active tab stop.
      const items = svg.id === "scatter" && ["bubble","hex"].includes(ctx.state.chart)
        ? [...svg.querySelectorAll('.unit[role="button"][tabindex]')]
        : ctx.chartKeyboardItems(svg);
      if (!items.length) continue;
      const focused = items.find((el) => el === document.activeElement),
        selected = items.find(
          (el) =>
            el.dataset.regionKey === ctx.state.key ||
            el.dataset.memberId === ctx.selectedMember ||
            el.classList.contains("selected"),
        );
      const target = focused || selected || items[0];
      for (const el of svg.querySelectorAll('[role="button"][tabindex="0"]')) {
        if (el !== target) el.tabIndex = -1;
      }
      if (target.tabIndex !== 0) target.tabIndex = 0;
    }
  }

  document.addEventListener("keydown", (ev) => {
    const svg = ev.target.closest?.(
      "#map,#scatter,#village-map,#spatial-chart",
    );
    if (!svg) return;
    if (svg.id === "village-map" && ["+", "=", "-", "0"].includes(ev.key)) {
      ev.preventDefault();
      ctx
        .$(
          "#" +
            (ev.key === "0"
              ? "village-reset"
              : ev.key === "-"
                ? "village-zoom-out"
                : "village-zoom-in"),
        )
        .click();
      return;
    }
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ].includes(ev.key) ||
      !ev.target.matches('[role="button"]')
    )
      return;
    const items = ctx.chartKeyboardItems(svg),
      index = items.indexOf(ev.target);
    if (index < 0 || !items.length) return;
    ev.preventDefault();
    const next =
      ev.key === "Home"
        ? 0
        : ev.key === "End"
          ? items.length - 1
          : (index +
              (["ArrowRight", "ArrowDown"].includes(ev.key) ? 1 : -1) +
              items.length) %
            items.length;
    items[index].tabIndex = -1;
    items[next].tabIndex = 0;
    items[next].focus();
  });

  ctx
    .$(".research-menu-items")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="cartography-open">製圖設定</button>',
    );
  document.body.insertAdjacentHTML(
    "beforeend",
    '<dialog id="cartography-dialog" class="scatter-settings-dialog"><div class="filter-title"><h2>製圖設定</h2><button id="cartography-close" aria-label="關閉製圖設定">×</button></div><div class="cartography-options"><label>標籤密度<select id="cartography-labels"><option value="sparse">精簡 · 主要城市與東部</option><option value="standard">標準 · 圖內縣市名</option><option value="rich">密集 · 短地名與鄉鎮</option></select></label><label>行政邊界<select id="cartography-boundaries"><option value="county">縣市優先</option><option value="town">顯示鄉鎮界</option><option value="subtle">低對比邊界</option></select></label><label>離島配置<select id="cartography-insets"><option value="expanded">放大分幅</option><option value="compact">緊湊分幅</option><option value="true-position">真實位置 · 同比例</option></select></label></div><p>標籤會避讓文字，選取及懸浮地區優先；關閉「地名」時僅保留目前檢視及懸浮標籤。放大分幅各自投影。真實位置使用全臺同一投影與比例。選區圖以官方村里歸屬合併，不是測量界線。</p><p>設定隨分析連結保存。各選舉的來源與圖資版本可在「資料與方法」查看。</p></dialog>',
  );
  ctx.$("#cartography-open").onclick = () => {
    for (const key of Object.keys(ctx.state.cartography))
      ctx.$("#cartography-" + key).value = ctx.state.cartography[key];
    ctx.$("#cartography-dialog").showModal();
  };
  ctx.$("#cartography-close").onclick = () =>
    ctx.$("#cartography-dialog").close();
  for (const key of Object.keys(ctx.state.cartography))
    ctx.$("#cartography-" + key).onchange = (ev) => {
      ctx.state.cartography[key] = ev.target.value;
      ctx.updateUI();
      ctx.buildMap();
      ctx.updateHash();
    };
}
