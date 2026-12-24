import { normalizeArt } from "../geography/finishes.js";
import { candidateMark } from "../ui/elected-mark.js";
import { partyIcon, partySwatch } from "../ui/party-emblems.js";
import { candidatePortrait } from "../ui/candidate-portraits.js";
import { motionDuration } from "../core/motion.js";
import { capabilitiesFor } from "../core/capabilities.js";
import { isCatalogId, catalogId } from "../core/capabilities.js";
/** Explicit module installer; dependencies are supplied by the application context. */
import { readRoute } from "../core/product-route.js";
export function install(ctx) {
  Object.assign(ctx, {
    countyColorScale,
    toast,
    selectRegion,
    resetSelection,
    setElection,
    updateUI,
    renderPrimaryUI,
    national,
    renderNational,
    resultCandidates,
    renderDetail,
    renderNationalOverview,
    legendRamp,
    renderLegend,
    drawScatter,
    renderTable,
    togglePin,
    renderDrawer,
    renderDrawerBase,
    openDrawer,
    reflowWorkbenchCanvas,
    scheduleCanvasReflow,
    init,
  });
  /* Election Atlas: local CEC data, D3 geometry/zoom, no runtime API dependency. */
  ("use strict");
  ctx.$ = (s) => document.querySelector(s);
  ctx.$$ = (s) => [...document.querySelectorAll(s)];
  ctx.$("#metric-info").onclick = () => {
    const pop = ctx.$("#metric-info-popover"),
      button = ctx.$("#metric-info");
    pop.hidden = !pop.hidden;
    button.setAttribute("aria-expanded", String(!pop.hidden));
    if (pop.hidden) return;
    const d = ctx.metricDefinition(),
      row = (k, v) => "<div><small>" + k + "</small><span>" + ctx.esc(v) + "</span></div>";
    pop.innerHTML =
      "<b>" +
      ctx.esc(d.title) +
      "</b>" +
      row("公式", d.formula) +
      row("單位", d.unit) +
      row("統計層級", d.level) +
      row("分母", d.denominator) +
      row("加權", d.weighted) +
      row("跨屆比較", d.comparable);
  };
  ctx.$("#boundary-badge").onclick = () => ctx.$("#source-badge")?.click();
  ctx.COLORS = {
    民進黨: "#16804f",
    國民黨: "#2758b5",
    民眾黨: "#267b84",
    無黨籍: "#81613d",
    親民黨: "#cf7c30",
    同意: "#218378", 不同意: "#a45453",
  };
  ctx.ACCESSIBLE_COLORS = { 同意: "#167566", 不同意: "#a34064", 民進黨: "#007f5b", 國民黨: "#0066a6", 民眾黨: "#9d4278", 無黨籍: "#626262", 親民黨: "#996500" };
  ctx.color = (p) => (ctx.colorMode === "accessible" ? ctx.ACCESSIBLE_COLORS[p] : ctx.COLORS[p]) || "#9983b4";
  const wholeNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  ctx.fmt = (n) => wholeNumber.format(Number(n || 0));
  ctx.pct = (n) => (!Number.isFinite(n) ? "—" : Number(n).toFixed(2) + "%");
  ctx.sign = (n) => (n > 0 ? "+" : "") + n.toFixed(2);
  ctx.esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  ctx.CFG = {
    president: { year: 2024, title: "總統副總統", date: "01.13", pres: true },
    legislator: { year: 2024, title: "區域立法委員", date: "01.13" },
  };
  // Historical elections live in a large dist/elections-history.json that is fetched
  // lazily (on first use), never on a plain 2024 page load. This tiny static index
  // gives each id its year/title/pres/level so controls work before records arrive.
  ctx.HISTORY_META = {};
  ctx.electionIndex = () => ctx.loadJSON("election-index.json");
  ctx.catalogElection = () => undefined;
  ctx.applyElectionGeography = () => {};
  let catalogModule;
  ctx.ensureCatalogElection = async id => {
    if (!isCatalogId(id)) return;
    await (catalogModule ||= import("../data/main-election-catalog.js").then(module => module.installMainElectionCatalog(ctx)));
    await ctx.ensureCatalogElection(id);
  };
  const HIST_META = [
    ...[1996, 2000, 2004, 2008, 2012, 2016, 2020].map((y) => [`president_${y}`, y, "總統副總統", true]),
    ...[2014, 2018, 2022].map((y) => [`mayor_${y}`, y, "縣市長", false]),
    ...[2008, 2012, 2016, 2020, 2024].map((y) => [`partylist_${y}`, y, "立委政黨票", false]),
  ];
  for (const [id, year, title, pres] of HIST_META) {
    ctx.HISTORY_META[id] = { year, title, pres, level: "town", history: true };
    ctx.CFG[id] = ctx.HISTORY_META[id];
  }
  ctx.data = undefined;
  ctx.topology = undefined;
  ctx.counties = undefined;
  ctx.towns = undefined;
  ctx.records = undefined;
  ctx.geoByKey = {};
  ctx.mapSvg = undefined;
  ctx.world = undefined;
  ctx.zoom = undefined;
  ctx.transform = ctx.d3.zoomIdentity;
  ctx.w = 0;
  ctx.h = 0;
  ctx.toastTimer = undefined;
  ctx.state = {
    cartography: {
      labels: "standard",
      boundaries: "county",
      insets: "expanded",
    },
    e: "president",
    metric: "winner",
    level: "town",
    chart: "map",
    county: "",
    key: "",
    inspection: false,
    candidate: "賴清德",
    swingParty: "民進黨",
    labels: true,
    sort: "margin",
    brushed: [],
    brushEnabled: false,
    distribution: "swarm",
    pins: [],
    drawer: null,
  };
  ctx.duration = () => motionDuration("layout");
  function countyColorScale() {
    const ids = Object.keys(ctx.data.counties);
    return ctx.d3.scaleOrdinal(
      ids,
      ids.map((_, i) => ctx.d3.interpolateRainbow(i / ids.length)),
    );
  }

  function toast(text) {
    ctx.$("#toast").textContent = text;
    ctx.$("#toast").hidden = false;
    clearTimeout(ctx.toastTimer);
    ctx.toastTimer = setTimeout(() => (ctx.$("#toast").hidden = true), 2400);
  }
  function selectRegion(key, doZoom = false) {
    ctx.selectedMember = "";
    const r = ctx.records[key];
    if (!ctx.valid(r)) return;
    if (ctx.state.chart === "ternary" && r.town === "000" && !doZoom) ctx.contextCounty = r.county;
    Object.assign(
      ctx.state,
      ctx.selectionTransition(ctx.state, key, r, doZoom),
    );
    ctx.$("#search").value = "";
    ctx.$("#search-results").hidden = true;
    const opening = ctx.goToProductMode && !ctx.dualMode && document.body.classList.contains("detail-closed");
    if (ctx.goToProductMode && !ctx.dualMode && !ctx.compactInspection?.())
      document.body.classList.remove("detail-closed");
    // Paint the inspection and pin before refitting the map to a narrower pane.
    ctx.updateUI(opening && !doZoom && !ctx.isLeg() && ctx.state.chart==="map");
    if (doZoom && ctx.state.chart === "map") ctx.zoomToRegion(key);
  }
  function resetSelection() {
    ctx.selectedMember = "";
    ctx.state.brushed = [];
    ctx.state.key = "";
    ctx.state.inspection = false;
    ctx.state.county = "";
    ctx.$("#search").value = "";
    ctx.$("#search-results").hidden = true;
    ctx.updateUI();
    ctx.zoomTo(ctx.d3.zoomIdentity);
  }
  async function setElection(e, region = "") {
    if (ctx.resultPage || e==="legislator" || ctx.state.e==="legislator" || isCatalogId(e) || isCatalogId(ctx.state.e) || /^(partylist|mayor)_/.test(e) || /^(partylist|mayor)_/.test(ctx.state.e) || document.body.classList.contains("has-history-workspace")) {
      const target=new URL("explore/",document.baseURI);
      target.searchParams.set("e",e);
      if(region)target.searchParams.set("election-region",region);
      location.assign(target.href);
      return;
    }
    const request=ctx.electionRequest=(ctx.electionRequest||0)+1;
    if (isCatalogId(e)) {
      try { await ctx.ensureCatalogElection(e); }
      catch (error) {
        ctx.$("#election").value = ctx.state.e;
        ctx.refreshElectionLabel?.();
        ctx.toast(error.message);
        return;
      }
      if (request !== ctx.electionRequest) return;
    }
    if (/_\d{4}$/.test(e) && !ctx.data[e]) {
      try { await ensureHistory(); } catch (_) {
        ctx.$("#election").value=ctx.state.e; ctx.toast("歷屆結果未能載入，請重試"); return;
      }
      if(request!==ctx.electionRequest)return;
    }
    const previous={...ctx.state};
    ctx.applyElectionGeography(e);
    ctx.resetElectionAnalysis();
    ctx.state.e = e;
    ctx.pushChartRoute = true;
    if (ctx.isLeg()) ctx.loadDistrictScopes?.();
    ctx.state.inspection = false;
    ctx.records = ctx.data[e];
    ctx.state.key = "";
    ctx.state.county = countyForEntry(region);
    ctx.state.pins = [];
    ctx.state.brushed = [];
    ctx.state.brushEnabled = false;
    const switchedSeatView=(previous.e==="legislator")!==ctx.isLeg() && previous.chart==="small";
    if (switchedSeatView || !ctx.canShow(ctx.state.chart)) ctx.state.chart = ctx.defaultChart();
    if (!ctx.canUseMetric(ctx.state.metric)) ctx.state.metric = "winner";
    const names=ctx.ballotNames();
    ctx.state.candidate = names.includes(previous.candidate) ? previous.candidate : names[0] || "";
    ctx.state.otherCandidate = names.includes(previous.otherCandidate) && previous.otherCandidate!==ctx.state.candidate ?
      previous.otherCandidate : names.find(n=>n!==ctx.state.candidate) || "";
    ctx.state.drawer=null;
    document.body.classList.toggle("detail-closed", !ctx.catalogElection() || !!ctx.catalogElection().known.length || !ctx.catalogElection().geo);
    ctx.state.level = ctx.catalogElection()?.type || ((ctx.isLeg() || previous.e==="legislator") ? "town" : previous.level);
    ctx.$("#search").value = "";
    ctx.updateUI();
    ctx.buildMap();
    const changed=[];
    if(previous.chart!==ctx.state.chart)changed.push("已切換至本場選舉可用的圖表");
    if(previous.metric!==ctx.state.metric)changed.push("指標改為第一名");
    if(previous.candidate && ctx.state.candidate && previous.candidate!==ctx.state.candidate &&
       (["share","difference","advantage","bivariate"].includes(previous.metric) || previous.chart==="scatter"))
      changed.push("分析對象改為"+ctx.state.candidate);
    if(previous.key || previous.county || previous.brushed.length || previous.pins.length)changed.push("已清除上一屆地區選取");
    if(changed.length)ctx.toast(changed.join(" · "));
  }

  ctx.EXTRA_METRICS = {
    leadVotes: { title: "前兩名領先票數", unit: "票", formula: "領先票數＝第一名票數 − 第二名票數" },
    advantage: { title: "候選人相對全國優勢", unit: "個百分點", formula: "相對全國優勢＝地區得票率 − 全國得票率" },
    difference: { title: "候選人 A−B 得票率差", unit: "個百分點", formula: "A−B 差＝A 得票率 − B 得票率" },
    validVotes: { title: "有效票規模", unit: "票", formula: "有效票規模＝該地區有效票合計" },
    competitive: { title: "競爭差距分級", unit: "個百分點", formula: "競爭分級依前兩名差距（百分點）分帶著色" },
    bivariate: { title: "進階：得票率 × 投票率", unit: "%", formula: "雙變量：候選人得票率 × 投票率 3×3 分格" },
    enp: { title: "有效候選人數 ENP", unit: "位", formula: "ENP＝1 ÷ Σ（各候選人得票率²）" },
    concentration: { title: "得票集中度 HHI", unit: "", formula: "HHI＝Σ（各候選人得票率²），介於0–1" },
  };
  ctx.BASE_METRIC_FORMULAS = {
    winner: "第一名得票率＝第一名票數 ÷ 該地區有效票",
    runner: "第二名得票率＝第二名票數 ÷ 該地區有效票",
    margin: "競爭差距＝（第一名 − 第二名）÷ 該地區有效票",
    share: "候選人得票率＝該候選人票數 ÷ 該地區有效票",
    turnout: "投票率＝投票數 ÷ 選舉人數",
  };
  ctx.metricFormula = () => {
    const extra = ctx.EXTRA_METRICS[ctx.state.metric];
    if (extra)
      return extra.formula + (extra.unit ? "；單位 " + extra.unit : "") + "。";
    const unit = ctx.state.metric === "margin" ? "個百分點" : "%";
    return (
      (ctx.BASE_METRIC_FORMULAS[ctx.state.metric] || ctx.state.metric) +
      "；單位 " +
      unit +
      "。票數與百分點不使用同一圖例。"
    );
  };
  ctx.metricDefinition = () => {
    const m = ctx.state.metric,
      extra = ctx.EXTRA_METRICS[m],
      level = ctx.isLeg()
        ? "選區"
        : ctx.state.level === "town"
          ? "鄉鎮市區"
          : "縣市";
    const denominators = {
      turnout: "選舉人數",
      leadVotes: "無（票數差）",
      validVotes: "無（有效票合計）",
    };
    return {
      title: extra ? extra.title : { winner: "第一名得票率", runner: "第二名得票率", margin: "競爭差距", share: "候選人得票率", turnout: "投票率" }[m] || m,
      formula: extra ? extra.formula : ctx.BASE_METRIC_FORMULAS[m] || m,
      unit: extra ? extra.unit || "—" : m === "margin" ? "個百分點" : "%",
      level,
      denominator: denominators[m] || "該地區有效票",
      weighted: "地圖與列表為地區值；彙總讀數另以原始票數加權計算",
      comparable: ctx.isLeg()
        ? "選區範圍待核實，跨屆不直接比較"
        : ctx.state.level === "county"
          ? "縣市層級使用統一22範圍，跨屆可比"
          : "鄉鎮層級跨屆需邊界對應，未核驗前不可比",
    };
  };

  ctx.BIVARIATE_COLORS = [
    ["#e8e8e8", "#b5c0da", "#6c83b5"],
    ["#b8d6be", "#90b2b3", "#567994"],
    ["#73ae80", "#5a9178", "#2a5a5b"],
  ];
  ctx.metricMaximumRecords = null;
  ctx.metricMaximumCache = new Map();

  ctx.visualScheduler = ctx.createScheduler((reasons) => {
    ctx.pushChartRoute=reasons.includes("chart");
    try {ctx.updateUI();} finally {ctx.pushChartRoute=false;}
  });
  ctx.renderingUI = false;
  ctx.pendingUI = false;
  ctx.renderEpoch = 0;
  let plotFrame = 0;
  function paintPlot() {
    ctx.drawScatter(true);
    if (ctx.state.chart === "bubble") ctx.presentBubbleWorkspace?.();
    ctx.updateGroupMarks();
    ctx.presentResearchWorkspace?.();
    ctx.presentStage?.();
    ctx.syncChartReadout?.();
  }
  function updateUI(inspecting = false) {
    if (!ctx.data) return;
    ctx.visualScheduler.cancel();
    if (ctx.renderingUI) {
      ctx.pendingUI = true;
      return;
    }
    if (plotFrame) {
      cancelAnimationFrame(plotFrame);
      plotFrame = 0;
      ctx.$("#scatter").removeAttribute("aria-busy");
      ctx.$("#map").removeAttribute("aria-busy");
    }
    ctx.renderingUI = true;
    const started = performance.now();
    try {
      const tip = ctx.$("#map-tooltip");
      if (tip?.classList.contains("plot-reading")) {
        tip.hidden = true;
        tip.classList.remove("plot-reading");
        tip.style.removeProperty("transform");
        delete tip.dataset.place;
      }
      ctx.beginVisualUpdate?.();
      // Once the transfer anchors have been read, the outgoing dense plot
      // should not participate in layout for the next set of controls.
      const staged = ctx.motionCross && ctx.pushChartRoute && ctx.goToProductMode &&
        ctx.state.level === "town" && !ctx.dualMode && !ctx.isLeg() &&
        ["hex","bubble","map","small","ternary"].includes(ctx.state.chart) && !ctx.state.county &&
        !ctx.filterActive && !ctx.state.brushed.length;
      if (staged && ["hex","bubble-workspace","small","ternary"].includes(ctx.altMode)) {
        ctx.$("#scatter").replaceChildren();
        ctx.altMode = "";
      }
      ctx.hydrateRoute();
      ctx.normalizeWorkbenchState();
      normalizeArt(ctx);
      const hasResults = ctx.prepareAnalysisState();
      // Measure and draw in the requested layout, before any chart reads its canvas.
      document.body.dataset.chart=ctx.state.chart;
      document.body.dataset.election=ctx.state.e;
      const layoutBeforeControls = ctx.canvasLayoutSignature;
      const plotAfterLayout = !!ctx.goToProductMode && ctx.state.chart!=="map" && hasResults;
      const splitMap = staged && hasResults && ctx.state.chart === "map" && !!ctx.world;
      const splitPaint = splitMap || (staged && plotAfterLayout && ["bubble","hex","small","ternary"].includes(ctx.state.chart));
      if(plotAfterLayout){
        ctx.prepareChartOptions();
        ctx.prepareStatisticsControls();
        ctx.$("#relative-control").hidden=ctx.state.chart!=="small" || ctx.isLeg();
      }
      ctx.renderNationalStable();
      if (hasResults) {
        ctx.renderPrimaryUI(splitMap);
        ctx.presentWorkbench();
        ctx.presentAnalysis();
      } else ctx.renderEmptyAnalysis();
      ctx.presentParliament();
      ctx.presentParliamentDetail();
      ctx.presentAccessibility();
      ctx.updateDistrictGeometry();
      ctx.presentControls();
      const badge = ctx.$("#boundary-badge");
      if (badge)
        badge.textContent = ctx.catalogElection() ? (ctx.catalogElection().districts ? "當屆選區圖資" : "選舉資料與地理範圍") : ctx.isLeg()
          ? "衍生區域選區範圍"
          : (ctx.state.level === "town" ? "鄉鎮市區界" : "縣市界") +
            (ctx.CFG[ctx.state.e].year < 2024 ? " · 按現行範圍彙整" : " · Taiwan Atlas");
      ctx.presentWorkspace?.();
      if(!plotAfterLayout) ctx.presentResearchWorkspace?.();
      if (document.documentElement.dataset.page !== "home") ctx.presentReadingPage?.();
      ctx.presentProductPage?.();
      ctx.presentWorkspaceDock?.();
      ctx.presentDesktopExperience?.();
      ctx.presentAtlasShell?.();
      // Labels, view controls and contextual actions can change a pane's size.
      // Commit that layout before capturing motion endpoints or serving a reading.
      const needsMap = ctx.goToProductMode && hasResults && (ctx.state.chart==="map" || ctx.dualMode) &&
        layoutBeforeControls && (!ctx.world || layoutBeforeControls!==canvasLayoutSignature());
      const refit = needsMap && inspecting === true && ctx.world;
      if (needsMap && !refit && (ctx.dualMode || !ctx.world ||
          ctx.w !== ctx.$("#map-host").clientWidth || ctx.h !== ctx.$("#map-host").clientHeight))
        ctx.buildMap();
      if (plotAfterLayout && !layoutBeforeControls && ctx.state.chart==="bubble" && !ctx.dualMode) {
        // The initial layout pass handles controls. Draw the packed chart after yielding.
        ctx.prepareBubbleLayout?.();
        ctx.initialBubbles = true;
      } else if (splitPaint) {
        // Let the new toolbar settle before mounting hundreds of marks.
        // A later selection owns the next paint and cancels this callback.
        const target = ctx.$(splitMap ? "#map" : "#scatter");
        const chart = ctx.state.chart;
        target.setAttribute("aria-busy","true");
        if (!splitMap) target.dataset.renderReady="false";
        plotFrame = requestAnimationFrame(() => {
          plotFrame = 0;
          target.removeAttribute("aria-busy");
          if (ctx.state.chart !== chart) return;
          if (splitMap) {
            target.removeAttribute("hidden");
            ctx.updateMap();
            ctx.refreshLinkedMarks?.();
          } else {
            paintPlot();
            if (chart === "small" || chart === "ternary") target.dataset.renderReady="true";
          }
          document.body.dataset.renderMs = (performance.now() - started).toFixed(2);
          ctx.finishVisualUpdate?.();
          requestAnimationFrame(ctx.updateChartTabStops);
        });
      } else if (plotAfterLayout) {
        paintPlot();
      } else if (needsMap) {
        ctx.updateGroupMarks();
        ctx.refreshLinkedMarks?.();
      }
      ctx.canvasLayoutSignature = canvasLayoutSignature();
      if (refit) {
        const world = ctx.world;
        // A resize, navigation or another rebuild supersedes this request.
        requestAnimationFrame(() => setTimeout(() => {
          if (ctx.world===world && ctx.state.chart==="map" && !ctx.dualMode &&
              (ctx.w!==ctx.$("#map-host").clientWidth || ctx.h!==ctx.$("#map-host").clientHeight)) ctx.buildMap();
        },0));
      }
      if (!splitPaint) {
        ctx.finishVisualUpdate?.();
        requestAnimationFrame(ctx.updateChartTabStops);
      }
      ctx.store.commit();
      ctx.updateHash();
      ctx.recordRecentView?.();
      document.body.dataset.renderEpoch = String(++ctx.renderEpoch);
      document.body.dataset.renderMs = (performance.now() - started).toFixed(2);
    } finally {
      ctx.renderingUI = false;
      if (ctx.pendingUI) {
        ctx.pendingUI = false;
        queueMicrotask(ctx.updateUI);
      }
    }
  }
  function renderPrimaryUI(deferMap = false) {
    ctx.$("#election").value = ctx.state.e;
    ctx.refreshElectionLabel?.();
    ctx.$("#county-filter").value = ctx.state.county;
    ctx.$("#sort").value = ctx.state.sort;
    ctx.$("#breadcrumb").innerHTML =
      '<button data-crumb="all">全臺</button>' +
      (ctx.state.county
        ? '<span>/</span><button data-crumb="county">' +
          ctx.esc(ctx.data.counties[ctx.state.county]) +
          "</button>"
        : "") +
      (ctx.state.key && ctx.rec()?.town !== "000" && !ctx.isLeg()
        ? "<span>/</span><b>" +
          ctx.esc(
            ctx.state.inspection && !ctx.state.county
              ? ctx.areaName(ctx.rec(), true)
              : ctx.rec().name,
          ) +
          "</b>"
        : ctx.isLeg() && ctx.state.key
          ? "<span>/</span><b>第" + Number(ctx.rec().district) + "選區</b>"
          : "");
    ctx.$('[data-crumb="all"]').onclick = ctx.resetSelection;
    if (ctx.$('[data-crumb="county"]'))
      ctx.$('[data-crumb="county"]').onclick = () => {
        if (ctx.isLeg()) {
          ctx.state.key = "";
          ctx.updateUI();
        } else ctx.selectRegion(ctx.state.county + "/000");
      };
    ctx.$$("[data-metric]").forEach((b) => {
      b.classList.toggle("active", ctx.state.metric === b.dataset.metric);
      b.setAttribute("aria-pressed", ctx.state.metric === b.dataset.metric);
      b.disabled =
        (ctx.isLeg() &&
          (ctx.state.chart === "map" ||
            !["winner", "runner", "margin", "turnout"].includes(
              b.dataset.metric,
            ))) ||
        !ctx.canUseMetric(b.dataset.metric);
    });
    ctx.$$("[data-level]").forEach((b) => {
      b.classList.toggle("active", ctx.state.level === b.dataset.level);
      const geo = capabilitiesFor(ctx.state.e).geography || [];
      b.disabled =
        ctx.isLeg() ||
        !geo.includes(b.dataset.level) ||
        (!ctx.goToProductMode && !ctx.dualMode &&
          (ctx.state.chart === "hex" || ctx.state.chart === "bubble"));
    });
    const townUnit = ctx.catalogElection()?.hasDistrictRows && !ctx.catalogElection().isTownshipOffice ? "選區" : "鄉鎮市區";
    const townButton = ctx.$("[data-level=town]");
    if (townButton.textContent !== townUnit) townButton.textContent = townUnit;
    ctx.$$("button[data-chart]").forEach((b) => {
      b.classList.toggle("active", ctx.state.chart === b.dataset.chart);
      const views = capabilitiesFor(ctx.state.e).views || [];
      b.disabled = !views.includes(b.dataset.chart);
      b.hidden = b.disabled || (b.dataset.chart === "scatter" && ctx.flatChartTabs?.matches);
    });
    ctx.$("#distribution-filter").hidden = ctx.state.chart !== "scatter" || !!ctx.flatChartTabs?.matches;
    ctx.$("#distribution-style").value = ctx.state.distribution;
    ctx.$("#labels-toggle").hidden = ctx.catalogElection() && !ctx.catalogElection().geo || !["map","hex"].includes(ctx.state.chart);
    ctx.$("#labels-toggle").classList.toggle("active", ctx.state.labels);
    ctx.$("#labels-toggle").setAttribute("aria-pressed", ctx.state.labels);
    ctx.$("#candidate-filter").hidden =
      !["share", "swing", "advantage", "difference", "bivariate"].includes(
        ctx.state.metric,
      ) || ctx.isLeg();
    if (!ctx.$("#candidate-filter").hidden) {
      const opts =
        ctx.state.metric === "swing"
          ? ["民進黨", "國民黨"]
          : ctx.data[ctx.state.e]["00000/000"].candidates.map((c) => c.name);
      ctx.$("#candidate-filter-label").textContent =
        ctx.state.metric === "swing" || ctx.partyBallot() ? "政黨" : "候選人";
      ctx.$("#candidate-select").innerHTML = opts
        .map((n) => "<option>" + ctx.esc(n) + "</option>")
        .join("");
      ctx.$("#candidate-select").value =
        ctx.state.metric === "swing"
          ? ctx.state.swingParty
          : ctx.state.candidate;
    }
    const resultOnly = ctx.catalogElection() && !ctx.catalogElection().geo;
    ctx.$("#catalog-result-sheet").hidden = !resultOnly;
    ctx.$(".map-workspace").classList.toggle("catalog-returns-only", !!resultOnly);
    ctx.$("#map").toggleAttribute("hidden", resultOnly || deferMap || ctx.state.chart !== "map");
    ctx.$("#scatter").toggleAttribute("hidden", ctx.state.chart === "map");
    ctx.$(".map-controls").hidden = resultOnly || ctx.state.chart !== "map" && !ctx.dualMode;
    ctx.$(".zoom-readout").hidden = resultOnly || ctx.state.chart !== "map" && !ctx.dualMode;
    ctx.$(".map-metrics").hidden = ["scatter", "ternary", "small"].includes(
      ctx.state.chart,
    );
    ctx.$("#brush-toggle").hidden = ctx.state.chart !== "ternary";
    ctx.$("#brush-toggle").classList.toggle("active", ctx.state.brushEnabled);
    ctx.$("#clear-brush").hidden = !ctx.state.brushed.length;
    ctx.$("#clear-brush").textContent =
      "已框選 " + ctx.state.brushed.length + " 地區 ×";
    ctx.$("#candidate-filter").hidden =
      ["scatter", "ternary", "small"].includes(ctx.state.chart) ||
      ctx.$("#candidate-filter").hidden;
    ctx.$("#map-context").textContent =
      ctx.isLeg() && ctx.state.chart === "map"
        ? "僅行政區定位。73個選區結果請切換分布圖或選取左側選區。"
        : "";
    ctx.$("#pin").disabled = !ctx.state.key;
    ctx
      .$("#pin")
      .classList.toggle("pinned", ctx.state.pins.includes(ctx.state.key));
    ctx.$("#pin").textContent = ctx.state.pins.includes(ctx.state.key)
      ? "✓ 已加入"
      : "＋ 比較";
    ctx.renderList();
    ctx.renderDetailStable();
    ctx.renderLegend();
    ctx.renderDrawer();
    if (!deferMap && (!ctx.goToProductMode || ctx.state.chart === "map" || ctx.dualMode)) ctx.updateMap();
    if (!ctx.goToProductMode && ctx.state.chart !== "map") ctx.drawScatter();
  }
  function national() {

    if (ctx.hasSharedBallot()) return ctx.rec("00000/000");
    const rs = ctx.catalogElection()?.known || Object.values(ctx.records).filter(
      (r) => ctx.valid(r) && r.town === "000",
    );
    const counts = {};
    rs.forEach((r) => {
      const c = ctx.winner(r);
      counts[c.party] = (counts[c.party] || 0) + 1;
    });
    let cast = rs.reduce((s, r) => s + r.cast, 0),
      eligible = rs.reduce((s, r) => s + r.eligible, 0);
    return {
      candidates: Object.entries(counts)
        .map(([party, votes]) => ({
          party,
          name: party,
          votes,
          share: (votes / rs.length) * 100,
        }))
        .sort((a, b) => b.votes - a.votes),
      turnout: eligible ? (cast / eligible) * 100 : null,
      total: rs.length,
      cast,
    };
  }
  function renderNational() {
    const cfg = ctx.CFG[ctx.state.e],
      r = ctx.national();
    const shared=ctx.hasSharedBallot(), unit=ctx.isLeg() || ctx.catalogElection()?.districts ? "席" : " 縣市";
    ctx.$("#score-year").textContent = cfg.year;
    ctx.$("#score-title").textContent = (cfg.catalog ? "" : "全國 · ") + cfg.title;
    ctx.$("#score-date").textContent =
      (cfg.date ? cfg.date+" · " : "") + (cfg.catalog ? ctx.catalogElection().entry.status : shared ? "全國結果" : "收錄 "+r.total+unit);
    ctx.$("#national-turnout").textContent = ctx.pct(r.turnout);
    ctx.$("#national-total").textContent = shared
      ? ctx.fmt(r.total) + " 張有效票"
      : cfg.catalog ? r.total + " 個有完整票數的結果單位" : ctx.fmt(r.cast) + " 人投票";
    ctx.$(".scoreboard").classList.toggle("many-results",r.candidates.length > 4);
    ctx.$("#national-scores").innerHTML = r.candidates
      .map(
        (c) =>
          '<button class="national-card ' +
          (ctx.state.metric === "share" && ctx.state.candidate === c.name
            ? "selected"
            : "") +
          '" style="--party:' +
          ctx.color(c.party) +
          '" data-national="' +
          ctx.esc(c.name) +
          '" ' +
          (!shared ? "disabled" : "") +
          ' title="' +
          (shared ? "查看" + ctx.esc(c.name) + "各地得票率" : "當選"+unit) +
          '"><span class="score-top"><span class="score-name">' +
          (shared && !ctx.partyBallot() ? candidatePortrait(c.name, ctx.state.e, c.party) : "") +
          (partyIcon(c.party, ctx.state.e) || "<i></i>") + ctx.esc(c.name) + candidateMark(ctx, r, c) +
          "</span><small>" +
          ctx.esc(shared ? (c.party===c.name?"":c.party) : "當選") +
          '</small></span><span class="score-main"><strong>' +
          (shared ? c.share.toFixed(2) : c.votes) +
          "<em>" +
          (shared ? "%" : unit) +
          "</em></strong><span>" +
          (shared ? ctx.fmt(c.votes) + " 票" : ctx.pct(c.share)) +
          "</span></span></button>",
      )
      .join("");
    ctx.$$("[data-national]").forEach(
      (b) =>
        (b.onclick = () => {
          const baseline = b.closest("details");
          if (baseline) baseline.open = false;
          ctx.activateViewScope?.("map");
          ctx.state.candidate = b.dataset.national;
          ctx.mapEncoding = "area";
          ctx.state.metric = "share";
          ctx.state.chart = "map";
          ctx.updateUI();
        }),
    );
  }
  function resultCandidates(r, seat = false) {
    return (
      '<div class="result-summary">' +
      r.candidates
        .map(
          (c) =>
            '<i style="background:' +
            ctx.color(c.party) +
            ";width:" +
            c.share +
            '%"></i>',
        )
        .join("") +
      '</div><div class="result-caption"><span>' +
      (seat ? (ctx.isLeg()||ctx.catalogElection()?.districts?"當選席次":"當選縣市數") : ctx.partyBallot() ? "政黨" : "候選人") +
      "</span><span>" +
      (seat ? (ctx.isLeg()||ctx.catalogElection()?.districts?"席次 / 占比":"縣市 / 占比") : r.catalogContest?.voteShareBasis === "cast" ? "占投票數 / 票數" : "得票率 / 票數") +
      "</span></div>" +
      r.candidates
        .map(
          (c) =>
            '<div class="result-candidate"><div class="result-top"><span class="result-name">' +
            (c.number
              ? '<small class="ballot-number">' + c.number + "</small>"
              : "") +
            (seat || ctx.partyBallot() ? "" : candidatePortrait(c.name, ctx.state.e, c.party)) +
            partyIcon(c.party, ctx.state.e) + ctx.esc(c.name) + candidateMark(ctx, r, c) +
            '</span><span class="result-share">' +
            (seat ? c.votes : Number.isFinite(c.share) ? c.share.toFixed(2) : "—") +
            "<small>" +
            (seat ? (ctx.isLeg()||ctx.catalogElection()?.districts?"席":" 縣市") : "%") +
            '</small></span></div><div class="result-meta"><span>' +
            ctx.esc(c.runningMate ? "副總統 " + c.runningMate : c.party) +
            "</span><span>" +
            (seat ? ctx.pct(c.share) : c.votes == null ? "—" : ctx.fmt(c.votes) + " 票") +
            '</span></div><div class="result-bar"><i style="background:' +
            ctx.color(c.party) +
            ";width:" +
            c.share +
            '%"></i></div></div>',
        )
        .join("")
    );
  }
  function renderDetail() {
    const catalog = ctx.catalogElection();
    if (catalog) {
      if(!ctx.hasSharedBallot() && !ctx.state.key && (!ctx.state.county || catalog.districts)){
        const area=ctx.data.counties[ctx.state.county] || catalog.entry.workbench.scope || "全臺";
        const units=ctx.scoped();
        const parties=Object.entries(Object.groupBy(units,r=>r.candidates[0].party))
          .map(([party,set])=>({party,name:party,votes:set.length,share:set.length*100/units.length}))
          .sort((a,b)=>b.votes-a.votes);
        ctx.$("#detail-title").textContent=area;
        ctx.$("#detail-scope").textContent=catalog.districts?"區域席次":"各地當選人所屬政黨";
        ctx.$("#detail-stats").textContent=units.length+(catalog.districts?" 選區":" 縣市");
        ctx.$("#detail-result").innerHTML=ctx.resultCandidates({candidates:parties},true);
        ctx.$("#detail-chart").replaceChildren();
        ctx.$("#detail-note").textContent=capabilitiesFor(ctx.state.e).note;
        return;
      }
      const row = ctx.records[ctx.state.key] || (ctx.state.county && ctx.records[ctx.state.county + "/000"]) ||
        ctx.records["00000/000"] || Object.values(ctx.records).find(r=>!ctx.state.county || r.county === ctx.state.county);
      ctx.$("#detail-title").textContent = row?.name || catalog.entry.workbench.title;
      ctx.$("#detail-scope").textContent = catalog.entry.status +
        (catalog.entry.passed == null ? "" : catalog.entry.passed ? " · 通過" : " · 未通過");
      ctx.$("#detail-title").title = catalog.entry.date + " · " + catalog.entry.workbench.title;
      ctx.$("#detail-stats").innerHTML = row?.total > 0 ? '<div class="detail-stat"><small>' + (row.catalogContest.allocation ? "彙計票數" : "有效票") +
        '</small><strong>' + ctx.fmt(row.total) + '</strong></div>' : "";
      const results = row ? row.catalogContest.allocation
        ? '<table class="detail-allocation"><thead><tr><th>政黨</th><th>彙計票數</th><th>不分區</th><th>僑選</th><th>合計席次</th></tr></thead><tbody>' +
          row.candidates.map(c => '<tr><th scope="row">' + partyIcon(c.party,ctx.state.e) + ctx.esc(c.name) + "</th><td>" + ctx.fmt(c.votes) +
            "</td><td>" + c.listed + "</td><td>" + c.overseas + "</td><td>" + c.seats + "</td></tr>").join("") + "</tbody></table>"
        : ctx.resultCandidates(row) : "<p>得票明細待核</p>";
      ctx.$("#detail-result").innerHTML = results;
      if (!catalog.geo) ctx.$("#catalog-result-sheet").innerHTML = '<div class="catalog-sheet-kicker">' +
        ctx.esc(catalog.entry.date) + " · " + ctx.esc(catalog.entry.status) + "</div><h1>" +
        ctx.esc(catalog.entry.workbench.title) + "</h1>" + (row?.name && row.name !== catalog.entry.workbench.title
          ? '<p class="catalog-sheet-scope">' + ctx.esc(row.name) + "</p>" : "") + results;
      ctx.$("#detail-chart").textContent = "";
      const note = ctx.$("#detail-note");
      note.textContent = catalog.entry.note || capabilitiesFor(ctx.state.e).note;
      if (catalog.entry.source?.startsWith("https://")) {
        const source = document.createElement("a");
        source.href = catalog.entry.source;
        source.textContent = " · 查閱原始來源 ↗";
        note.append(source);
      }
      if (!catalog.geo) {
        const evidence = document.createElement("p");
        evidence.className = "catalog-sheet-evidence";
        evidence.append(...[...note.childNodes].map(node => node.cloneNode(true)));
        ctx.$("#catalog-result-sheet").append(evidence);
      }
      return;
    }
    if (
      ctx.hasSharedBallot() &&
      !ctx.state.key &&
      !ctx.state.county &&
      !ctx.state.brushed.length
    ) {
      ctx.renderNationalOverview();
      return;
    }
    let r = ctx.state.key
      ? ctx.rec()
      : ctx.hasSharedBallot() || (!ctx.isLeg() && ctx.state.county)
        ? ctx.state.county
          ? ctx.records[ctx.state.county + "/000"]
          : ctx.rec()
        : null;
    const aggregate = !r;
    ctx.$("#detail-title").textContent = ctx.state.key
      ? ctx.areaName(r)
      : ctx.state.county
        ? ctx.data.counties[ctx.state.county]
        : "全臺";
    ctx.$("#detail-scope").textContent = ctx.state.key
      ? ctx.isLeg()
        ? "區域立委 · 選區結果"
        : r.town === "000"
          ? "縣市結果"
          : "鄉鎮市區結果"
      : "全國概況";
    if (aggregate) {
      const rs = Object.values(ctx.records).filter(
        (r) =>
          ctx.valid(r) &&
          r.town === "000" &&
          (!ctx.state.county || r.county === ctx.state.county),
      );
      let n = {};
      rs.forEach((r) => {
        let p = ctx.winner(r).party;
        n[p] = (n[p] || 0) + 1;
      });
      r = {
        total: rs.length,
        turnout:
          (rs.reduce((s, r) => s + r.cast, 0) /
            rs.reduce((s, r) => s + r.eligible, 0)) *
          100,
        candidates: Object.entries(n)
          .map(([p, n]) => ({
            name: p,
            party: p,
            votes: n,
            share: (n / rs.length) * 100,
          }))
          .sort((a, b) => b.votes - a.votes),
      };
      if(!ctx.isLeg()){
        ctx.$("#detail-scope").textContent="依各縣市當選人所屬政黨";
        ctx.$("#detail-stats").innerHTML="";
        ctx.$("#detail-result").innerHTML=r.candidates.map(c=>'<div class="local-wins"><b>'+partyIcon(c.party, ctx.state.e)+ctx.esc(c.party)+'</b><strong>'+c.votes+' 縣市</strong></div>').join("");
        ctx.$("#detail-chart").replaceChildren();
        ctx.$("#detail-note").textContent="依已收錄縣市統計，候選人在各自選區內比較。";
        return;
      }
      ctx.$("#detail-stats").innerHTML =
        '<div class="detail-stat"><small>當選席次</small><strong>' +
        r.total +
        ' <em>席</em></strong></div><div class="detail-stat"><small>投票率</small><strong>' +
        ctx.pct(r.turnout) +
        "</strong></div>";
      ctx.$("#detail-result").innerHTML =
        ctx.resultCandidates(r, true) +
        (ctx.isLeg() && ctx.state.county
          ? rs
              .map(
                (x) =>
                  '<button class="district-button" data-district="' +
                  ctx.keyOf(x) +
                  '"><strong>第' +
                  Number(x.district) +
                  "選區</strong><span>" +
                  ctx.esc(x.candidates[0].name) +
                  " ↗</span></button>",
              )
              .join("")
          : "");
      ctx
        .$$("[data-district]")
        .forEach(
          (b) => (b.onclick = () => ctx.selectRegion(b.dataset.district)),
        );
      ctx.$("#detail-chart").innerHTML = "";
    } else {
      ctx.$("#detail-stats").innerHTML =
        '<div class="detail-stat"><small>有效票數</small><strong>' +
        ctx.fmt(r.total) +
        '</strong></div><div class="detail-stat"><small>投票率</small><strong>' +
        ctx.pct(r.turnout) +
        "</strong></div>";
      ctx.$("#detail-result").innerHTML = ctx.resultCandidates(r);
      const gap = r.candidates[0].votes - (r.candidates[1]?.votes || 0);
      ctx.$("#detail-chart").innerHTML =
        '<div class="chart-caption"><span>前兩名差距</span><span>' +
        ctx.fmt(gap) +
        ' 票</span></div><div class="margin-callout"><strong>' +
        r.margin.toFixed(2) +
        '</strong><span>百分點</span></div><div class="margin-axis"><i style="left:' +
        Math.min(r.margin / 30, 1) * 100 +
        '%"></i></div><div class="margin-axis-labels"><span>0 · 接近</span><span>15</span><span>30+</span></div>';
    }

    ctx.$("#detail-note").textContent = ctx.isLeg()
      ? "僅含區域立委 · 不含原住民、不分區"
      : ctx.state.e === "mayor_2022" && r.county === "10020"
        ? "選舉日期 2022.12.18 · 重行選舉"
        : ctx.state.key
          ? "當選標記依整場選舉 · 地區得票非當選判定"
          : "來源：中央選舉委員會 · 最終結果";
  }
  function renderNationalOverview() {
    const rs = ctx.scoped(),
      national = ctx.records["00000/000"],
      townLevel = rs.some((r) => r.town !== "000"),
      nearest = ctx.d3.least(rs, (r) => ctx.marginOf(r)),
      largest = ctx.d3.greatest(rs, (r) => r.total),
      maxima = national.candidates.map((c) => ({
        candidate: c,
        r: ctx.d3.greatest(rs, (r) => ctx.shareOf(r, c.name)),
      }));
    ctx.$("#detail-scope").textContent = "全國摘要在上方 · 目前分析尺度";
    ctx.$("#detail-title").textContent = "全臺觀測";
    ctx.$("#detail-stats").innerHTML =
      '<div class="detail-stat"><small>統計單位</small><strong>' +
      rs.length +
      " <em>" +
      (townLevel ? "鄉鎮" : "縣市") +
      '</em></strong></div><div class="detail-stat"><small>地區差距中位數</small><strong>' +
      ctx.d3.median(rs, ctx.marginOf).toFixed(2) +
      " <em>個百分點</em></strong></div>";
    function card(r, kicker, value, unit, note) {
      return (
        '<button class="overview-finding" data-overview-region="' +
        ctx.esc(ctx.keyOf(r)) +
        '"><small>' +
        kicker +
        " <span>定位 ↗</span></small><b>" +
        ctx.esc(ctx.areaName(r, true)) +
        "</b><strong>" +
        value +
        " <em>" +
        unit +
        "</em></strong><p>" +
        note +
        "</p></button>"
      );
    }
    ctx.$("#detail-result").innerHTML =
      card(
        nearest,
        "競爭最接近",
        ctx.fmt(nearest.candidates[0].votes - nearest.candidates[1].votes),
        "票",
        ctx.marginOf(nearest).toFixed(3) + " 個百分點 · 前兩名差距",
      ) +
      card(
        largest,
        "有效票最多",
        ctx.fmt(largest.total),
        "票",
        "占全國有效票 " +
          ((largest.total / national.total) * 100).toFixed(2) +
          "%",
      ) +
      '<section class="overview-maxima"><h3>各' + (ctx.partyBallot() ? "政黨" : "候選人") + '最高得票率</h3>' +
      maxima
        .map(
          ({ candidate: c, r }) =>
            '<button data-overview-region="' +
            ctx.esc(ctx.keyOf(r)) +
            '"><span>' + partySwatch(c.party, ctx.color(c.party), ctx.state.e) + ctx.esc(c.name) +
            "<small>" +
            ctx.esc(ctx.areaName(r, true)) +
            "</small></span><strong>" +
            ctx.pct(ctx.shareOf(r, c.name)) +
            "</strong></button>",
        )
        .join("") +
      "</section>";
    ctx.$("#detail-chart").innerHTML =
      '<details class="overview-national"><summary>全國票數與投票資料</summary><p>有效票 ' +
      ctx.fmt(national.total) +
      " · 投票數 " +
      (national.cast == null ? "—" : ctx.fmt(national.cast)) +
      " · 選舉人 " +
      (national.eligible == null ? "—" : ctx.fmt(national.eligible)) +
      "</p>" +
      national.candidates
        .map(
          (c) => "<p>" + ctx.esc(c.name) + "　" + ctx.fmt(c.votes) + " 票</p>",
        )
        .join("") +
      "</details>";
    ctx.$("#detail-note").textContent =
      "以目前尺度比較地區；最高得票率與最大票源的意義不同。";
    for (const button of ctx.$$("[data-overview-region]")) {
      button.onclick = () => ctx.selectRegion(button.dataset.overviewRegion);
      button.onpointerenter = () => {
        const key = button.dataset.overviewRegion;
        ctx.world
          ?.selectAll(".geo")
          .classed("hovering", (f) => ctx.geoKey(f) === key);
      };
      button.onpointerleave = () =>
        ctx.world?.selectAll(".geo").classed("hovering", false);
    }
  }
  function legendRamp(cs, ticks) {
    return (
      '<div class="legend-ramp">' +
      cs.map((c) => '<i style="background:' + c + '"></i>').join("") +
      '</div><div class="legend-ticks">' +
      ticks.map((t) => "<span>" + t + "</span>").join("") +
      "</div>"
    );
  }
  function renderLegend() {
    if (ctx.EXTRA_METRICS[ctx.state.metric] && ctx.state.chart === "map") {
      ctx.$("#legend").innerHTML = ctx.extraMetricLegend();
      ctx.$$("#legend .bivariate-cell").forEach((cell) => {
        cell.classList.toggle(
          "active",
          ctx.bivariateHighlightCell === cell.dataset.bi,
        );
        cell.onclick = () => ctx.toggleBivariateHighlight(cell.dataset.bi);
      });
      ctx.$("#view-description").textContent =
        ctx.EXTRA_METRICS[ctx.state.metric].title;
      return;
    }
    ctx.$("#chart-coordinate").textContent = "TAIWAN · EPSG:4326";
    if (ctx.state.chart === "hex" || ctx.state.chart === "bubble") {
      ctx.renderAlternativeLegend();
      return;
    }
    const name = ctx.state.level === "town"
      ? ctx.catalogElection()?.hasDistrictRows && !ctx.catalogElection().isTownshipOffice ? "選區" : "鄉鎮市區"
      : "縣市";
    let html = "";
    if (ctx.state.chart === "scatter") {
      html =
        '<div class="legend-title">圓面積＝有效票數 · 色彩＝得票最多者政黨</div>';
      ctx.$("#view-description").textContent =
        "投票率 × 前兩名差距 · 點選圓點查看結果";
    } else if (ctx.isLeg()) {
      html =
        '<div class="legend-title">行政區定位</div><div class="legend-foot">選區邊界待核實，請以列表與分布圖閱讀結果。</div>';
      ctx.$("#view-description").textContent = "行政區位置 · 非立委選區圖";
    } else {
      const ramp = ctx.d3.range(9);
      if (["winner","runner"].includes(ctx.state.metric)) {
        const index=ctx.state.metric==="winner"?0:1;
        const parties=new Set(ctx.scoped().map(r=>r.candidates[index]?.party).filter(Boolean));
        if(ctx.CFG[ctx.state.e].pres) ctx.national().candidates.forEach(c=>parties.add(c.party));
        const totals=new Map();
        for (const row of ctx.scoped()) {
          const key=row.candidates[index]?.party;
          totals.set(key,(totals.get(key)||0)+1);
        }
        const maximum=Math.max(1,...totals.values());
        const compactList=ctx.atlasDesktop?.matches && !ctx.dualMode && ctx.state.chart==="map" && ctx.mapEncoding==="area" && parties.size<=4;
        html='<div class="legend-title">'+name+(index?" · 第二名政黨":" · 第一名政黨")+'</div><div class="legend-parties">'+
          [...parties].sort((a,b)=>compactList?(totals.get(b)||0)-(totals.get(a)||0):0).map(p=>{
            const count = totals.get(p)||0;
            if(compactList) return '<span class="party-meter"'+(count?' data-party-preview="'+ctx.esc(p)+'"':'')+'>'+partyIcon(p,ctx.state.e)+ctx.esc(p)+'<i style="--strength:'+100*count/maximum+'%;--party:'+ctx.color(p)+'"></i><b>'+count+'</b></span>';
            const preview = count && !ctx.dualMode ? ' data-party-preview="'+ctx.esc(p)+'"' : '';
            return '<span'+preview+'><i style="background:'+ctx.color(p)+'"></i>'+partyIcon(p, ctx.state.e)+ctx.esc(p)+' '+count+'</span>';
          }).join("")+'</div>';
      }
      if (ctx.state.metric === "margin")
        html =
          '<div class="legend-title">' + name + ' · 前兩名差距 · 百分點</div>' +
          ctx.legendRamp(
            ramp.map((v) =>
              ctx.d3.interpolateRgbBasis([
                "#fff3dd",
                "#f9bf76",
                "#df684b",
                "#a42f47",
              ])(v / 8),
            ),
            ["0", "10", "20", "35+"],
          );
      if (ctx.state.metric === "turnout")
        html =
          '<div class="legend-title">' + name + ' · 投票率 · %</div>' +
          ctx.legendRamp(
            ramp.map((v) => ctx.d3.interpolateRgb("#eee9f0", "#66507a")(v / 8)),
            ["30%", "50%", "70%", "85%+"],
          );
      if (ctx.state.metric === "share") {
        const c = ctx
          .rec("00000/000")
          .candidates.find((c) => c.name === ctx.state.candidate);
        html =
          '<div class="legend-title">' + name + " · " +
          ctx.esc(ctx.state.candidate) +
          "得票率 · %</div>" +
          ctx.legendRamp(
            ramp.map((v) =>
              ctx.d3.interpolateRgb("#e6edf3", ctx.color(c?.party))(v / 8),
            ),
            ["0%", "20%", "40%", "65%+"],
          );
      }
      if (ctx.state.metric === "swing")
        html =
          '<div class="legend-title">' + name + " · " +
          ctx.state.swingParty +
          " · 2024 − 2020 得票率 · 百分點</div>" +
          ctx.legendRamp(
            ramp.map((v) =>
              v < 4
                ? ctx.d3.interpolateRgb("#4779b3", "#f3f4f5")(v / 4)
                : ctx.d3.interpolateRgb("#f3f4f5", "#d8803b")((v - 4) / 4),
            ),
            ["−25", "減少 ← 0 → 增加", "+25"],
          ) +
          '<div class="legend-foot">同代碼地區比較 · 不代表個別選民轉投</div>';
      ctx.$("#view-description").textContent =
        name +
        " · " +
        {
          winner: "第一名",
          runner: "第二名",
          margin: "前兩名差距",
          share: ctx.state.candidate + " 得票率",
          turnout: "投票率",
          swing: "2020→2024 政黨得票率變化",
        }[ctx.state.metric];
    }
    const legend = ctx.$("#legend");
    legend.innerHTML = html;
    const clear = () => ctx.$("#map").querySelectorAll(".party-muted").forEach(el=>el.classList.remove("party-muted"));
    clear();
    for (const item of legend.querySelectorAll("[data-party-preview]")) {
      item.onpointerenter = () => {
        const index = ctx.state.metric === "runner" ? 1 : 0;
        const party = item.dataset.partyPreview;
        const layer = ctx.state.level === "town" ? ".town-geometries" : ".county-geometries";
        ctx.$$("#map "+layer+" .geo").forEach(el=>{
          const row=ctx.records[el.dataset.key];
          el.classList.toggle("party-muted", row?.candidates?.[index]?.party !== party);
        });
      };
      item.onpointerleave = clear;
    }
  }

  // A single chart dispatcher: preparation, geometry, annotations and export patterns.
  function drawScatter(prepared = false) {
    ctx.d3.select("#scatter").on(".zoom", null);
    const chart = ctx.state.chart;
    if (chart === "map") return;
    // Dual mode, saved views and programmatic route changes can bypass the picker.
    if ((chart==="ternary" && !ctx.drawTernary) ||
        (chart==="small" && !ctx.isLeg() && !ctx.drawSmallMultiples) ||
        (chart==="scatter" && !ctx.drawStatScatter)) {
      if (ctx.loadingPlot !== chart) {
        ctx.loadingPlot = chart;
        ctx.$("#scatter").replaceChildren();
        ctx.ensureFeature(chart).then(() => {
          if (ctx.state.chart === chart) ctx.updateUI();
        }, () => { /* ensureFeature reports the load error and permits retry. */ }).finally(() => {
          if (ctx.loadingPlot===chart) ctx.loadingPlot=null;
        });
      }
      return;
    }
    if (prepared !== true) {
      ctx.prepareChartOptions();
      ctx.prepareStatisticsControls();
    }

    if (ctx.state.chart === "scatter") {
      if (
        ["histogram", "ecdf", "box", "dumbbell"].includes(
          ctx.state.distribution,
        ) &&
        !ctx.isLeg()
      )
        ctx.drawStatTemplate();
      else if (ctx.state.distribution === "scatter") ctx.drawStatScatter();
      else {
        ctx.drawBeeswarm();
        ctx.decorateSwarmStatistics();
      }
    } else if (ctx.state.chart === "bubble") ctx.drawBubbleWorkspace();
    else ctx.drawAlternative();
    if (ctx.state.chart==="scatter" && ctx.state.distribution!=="swarm") ctx.renderChartFindings();
    ctx.decorateWorkbenchChart();
    ctx.decorateChartOptions();
    ctx.addNoDataPattern(ctx.d3.select("#scatter"));
    if (ctx.dualMode) ctx.chartToolsBottom();
  }
  function renderTable() {
    const rs = ctx.sortRecords(ctx.scoped());
    const cell = (term, value) => '<td' + (ctx.goToProductMode ? ' data-term="' + term + '"' : "") + ">" + value + "</td>";
    ctx.$("#drawer-summary").textContent =
      (ctx.state.county ? ctx.data.counties[ctx.state.county] + " · " : "") +
      rs.length +
      " 個" +
      (ctx.isLeg() || ctx.catalogElection()?.hasDistrictRows && ctx.state.level === "town" ? "選區" : ctx.state.level === "town" ? "鄉鎮市區" : "縣市");
    ctx.$("#data-rows").innerHTML = rs
      .map((r) => {
        let k = ctx.keyOf(r),
          c = r.candidates[0];
        const area = ctx.esc(ctx.areaName(r, true));
        const regionButton = ctx.goToProductMode
          ? '<button class="table-show-map" data-show-map="' + k + '" aria-label="在地圖查看' + area + '">' + area + " ↗</button>"
          : "<button>" + area + "</button>";
        return (
          '<tr data-table-region="' +
          k +
          '"><td>' +
          regionButton +
          "</td><td>" +
          partyIcon(c.party, ctx.state.e) + ctx.esc(c.name) +
          '</td><td style="color:' +
          ctx.color(c.party) +
          '">' +
          ctx.esc(c.party) +
          "</td>" +
          cell("share", ctx.pct(c.share)) +
          cell("valid_votes", ctx.fmt(r.total)) +
          cell("margin_pp", Number.isFinite(r.margin) ? r.margin.toFixed(2) + " 個百分點" : "—") +
          cell("turnout", ctx.pct(r.turnout)) +
          '<td><button class="compare-add" data-add-pin="' +
          k +
          '">' +
          (ctx.state.pins.includes(k) ? "✓ 已加入" : "＋ 加入") +
          "</button></td></tr>"
        );
      })
      .join("");
    ctx.$$("[data-table-region]").forEach(
      (tr) =>
        (tr.onclick = (ev) => {
          if (!ev.target.closest("[data-add-pin], [data-show-map]"))
            ctx.selectRegion(tr.dataset.tableRegion);
        }),
    );
    ctx
      .$$("[data-add-pin]")
      .forEach((b) => (b.onclick = () => ctx.togglePin(b.dataset.addPin)));
    for (const button of ctx.$$("[data-show-map]")) {
      button.onclick = () => ctx.goToProductMode("map", {
        chart: "map", r: button.dataset.showMap, detail: "1", inspect: "1", drawer: null, dual: null,
      });
    }
  }
  function togglePin(k = ctx.state.key) {
    if (!k) return;
    const i = ctx.state.pins.indexOf(k);
    if (i >= 0) ctx.state.pins.splice(i, 1);
    else {
      if (ctx.state.pins.length >= 3) {
        ctx.toast("最多比較3個地區；請先移除一個。");
        return;
      }
      ctx.state.pins.push(k);
      ctx.toast("已加入比較：" + ctx.areaName(ctx.records[k]));
    }
    ctx.updateUI();
  }
  function renderDrawer() {
    ctx.renderDrawerBase();
    ctx.renderComparisonWorkspace();
  }
  function renderDrawerBase() {
    const open = !!ctx.state.drawer;
    ctx.$("#drawer").hidden = !open;
    document.body.classList.toggle("drawer-open", open);
    ctx.$("#pin-count").textContent = ctx.state.pins.length + " / 3";
    ctx.$("#compare-count").textContent = ctx.state.pins.length + " / 3";
    ctx
      .$$("[data-drawer]")
      .forEach((b) =>
        b.classList.toggle("active", b.dataset.drawer === ctx.state.drawer),
      );
    ctx.$("#table-content").hidden = ctx.state.drawer !== "table";
    ctx.$("#compare-content").hidden = ctx.state.drawer !== "compare";
    ctx.$("#compare-content").innerHTML = ctx.state.pins.length
      ? ctx.state.pins
          .map((k) => {
            const r = ctx.records[k];
            return (
              '<div class="compare-card"><h3>' +
              ctx.esc(ctx.areaName(r, true)) +
              '<button data-remove-pin="' +
              k +
              '" aria-label="移除' +
              ctx.esc(ctx.areaName(r)) +
              '">×</button></h3><div class="compare-stats"><span>有效票<b>' +
              ctx.fmt(r.total) +
              "</b></span><span>投票率<b>" +
              ctx.pct(r.turnout) +
              "</b></span><span>差距<b>" +
              r.margin.toFixed(2) +
              " 個百分點</b></span></div>" +
              r.candidates
                .slice(0, 4)
                .map(
                  (c) =>
                    '<div class="compare-candidate"><span>' +
                    partyIcon(c.party, ctx.state.e) + ctx.esc(c.name) + candidateMark(ctx, r, c) +
                    '</span><span class="track"><i style="background:' +
                    ctx.color(c.party) +
                    ";width:" +
                    c.share +
                    '%"></i></span><b>' +
                    ctx.pct(c.share) +
                    "</b></div>",
                )
                .join("") +
              "</div>"
            );
          })
          .join("")
      : '<div class="empty-state"><b>選取地區，加入比較</b>點選右側「＋ 比較」或資料表的「＋ 加入」，最多比較3個地區。</div>';
    ctx
      .$$("[data-remove-pin]")
      .forEach((b) => (b.onclick = () => ctx.togglePin(b.dataset.removePin)));
  }
  function openDrawer(type) {
    ctx.state.drawer = type;
    ctx.renderDrawer();
    if (!ctx.goToProductMode || type === "table") ctx.renderTable();
    if (ctx.presentWorkspaceDock) {
      ctx.presentWorkspaceDock();
      ctx.updateHash();
    }
  }
  ctx.canvasScheduler = ctx.createScheduler(() => ctx.reflowWorkbenchCanvas());
  ctx.canvasLayoutSignature = "";
  function canvasLayoutSignature() {
    const host = ctx.$("#map-host"),
      workspace = ctx.$(".map-workspace");
    return [
        host.clientWidth,
        host.clientHeight,
        workspace.clientWidth,
        workspace.clientHeight,
        ctx.dualMode,
        ctx.dualSplit,
        ctx.dualFocus,
        ctx.$("#left-pane-head")?.clientHeight,
        ctx.$("#right-pane-head")?.clientHeight,
        ctx.$("#chart-options")?.clientHeight,
        ctx.$("#chart-legend-slot")?.clientHeight,
        ctx.$(".workspace-heading")?.clientHeight,
      ].join("|");
  }
  function reflowWorkbenchCanvas(force = false) {
    if (!ctx.data || !ctx.$("#map-host").clientWidth) return;
    if (ctx.dualMode) ctx.applyDualLayout();
    const workspace = ctx.$(".map-workspace"),
      signature = canvasLayoutSignature();
    if (!force && signature === ctx.canvasLayoutSignature) {
      workspace.dataset.layoutReady = "true";
      return;
    }
    ctx.canvasLayoutSignature = signature;
    if (ctx.goToProductMode && ctx.state.chart !== "map" && !ctx.dualMode) {
      if (!ctx.filterActive || ctx.state.brushed.length) {
        ctx.drawScatter();
        ctx.updateGroupMarks();
        ctx.refreshLinkedMarks?.();
        ctx.presentStage?.();
        ctx.presentDesktopExperience?.();
        ctx.syncAtlasTitle?.();
        requestAnimationFrame(ctx.updateChartTabStops);
      }
    } else {
      ctx.buildMap();
      ctx.updateUI();
    }
    workspace.dataset.layoutReady = "true";
  }
  function scheduleCanvasReflow() {
    if (!ctx.data) return;
    ctx.$(".map-workspace").dataset.layoutReady = "false";
    ctx.canvasScheduler.schedule("canvas-size");
  }
  // Lazily fetch the large history records once, on first use (selection or deep link).
  function ensureHistory() {
    if (ctx.historyReady) return Promise.resolve();
    if (!ctx._historyPromise) {
      ctx._historyPromise = ctx.loadJSON("elections-history.json")
        .then((res) => {
          for (const [id, e] of Object.entries(res.elections)) {
            ctx.data[id] = e.records;
            ctx.HISTORY_META[id] = { year: e.year, title: e.title, pres: !!e.pres, level: e.level || "town", history: true };
            ctx.CFG[id] = ctx.HISTORY_META[id];
          }
          ctx.historyReady = true;
        })
        .catch((err) => {
          console.warn("歷史選舉資料載入失敗", err);
          ctx._historyPromise = null;
          throw err;
        });
    }
    return ctx._historyPromise;
  }
  ctx.ensureHistory = ensureHistory;

  function countyForEntry(region) {
    if (!region) return "";
    const labels = Object.entries(ctx.data.counties);
    const exact = labels.find(([, label]) => label === region);
    if (exact) return exact[0];
    const aliases = {臺北縣:"新北市", 新北市:"臺北縣", 桃園縣:"桃園市", 桃園市:"桃園縣"};
    return labels.find(([,label]) => label === aliases[region])?.[0] || "";
  }
  async function init() {
    try {
      const p = readRoute();
      ctx.homeCompact = document.documentElement.dataset.page === "home" &&
        p.get("l") !== "town" && (!p.has("r") || p.get("r").endsWith("/000"));
      [ctx.data, ctx.topology] = await Promise.all(
        (ctx.homeCompact ? ["homepage.json", "home-counties.json"] : ["data.json", "towns-lod0.json"])
          .map(ctx.loadJSON),
      );
      ctx.homeHighlights = ctx.data.highlights;
      // History records are a large file: only fetch when the route opens one.
      ctx.counties = ctx.topojson.feature(
        ctx.topology,
        ctx.topology.objects.counties,
      ).features;
      ctx.towns = ctx.topojson.feature(
        ctx.topology,
        ctx.topology.objects.towns,
      ).features;
      ctx.standardGeography = {counties:ctx.counties, towns:ctx.towns, labels:ctx.data.counties};
      const legacy = p.has("source") || p.has("contest");
      if (legacy) {
        const index = await ctx.electionIndex();
        const entry = index.find(item=>item.id === p.get("contest") || item.local?.includes(p.get("source")));
        if (entry) p.set("e", entry.workbench.election || catalogId(entry.id));
        else p.set("choose-election", "1");
      }
      if (!ctx.homeCompact && /_\d{4}$/.test(p.get("e") || "")) await ensureHistory();
      if (!ctx.homeCompact && isCatalogId(p.get("e"))) {
        try {
          await ctx.ensureCatalogElection(p.get("e"));
          ctx.applyElectionGeography(p.get("e"));
          const contestKey = ctx.catalogElection(p.get("e")).actual.get(p.get("district"));
          if (contestKey) {
            p.set("r", contestKey);
            p.set("inspect", "1");
            if (!p.has("atlas")) p.set("detail", "1");
          }
        } catch (error) {
          ctx.toast(error.message || "選舉未能載入");
          p.delete("e");
        }
      }
      const located = countyForEntry(p.get("locate"));
      if (located) {
        p.set("r",located + "/000");
        p.set("inspect","1");
        p.delete("locate");
      }
      const selectedCounty = countyForEntry(p.get("election-region") || (legacy ? p.get("county") : ""));
      if (selectedCounty) p.set("c",selectedCounty);
      if (legacy || located || p.has("district") || p.has("election-region")) {
        p.delete("election-region");
        for (const key of ["source","contest","county","district","show","type","year","q"]) p.delete(key);
        const url = new URL(location.href);
        url.search = p;
        history.replaceState(null,"",url);
      }
      ctx.lodFeatures[0] = new Map(
        [...ctx.counties, ...ctx.towns].map((f) => [ctx.geoKey(f), f]),
      );
      if (ctx.CFG[p.get("e")] && ctx.data[p.get("e")]) ctx.state.e = p.get("e");
      ctx.records = ctx.data[ctx.state.e];
      ctx.state.brushed = (p.get("selection") || "")
        .split(",")
        .filter((k) => ctx.valid(ctx.records[k]))
        .slice(0, 368);
      if (p.get("distribution") === "scatter")
        ctx.state.distribution = "scatter";
      if (ctx.records[p.get("r")]) ctx.state.key = p.get("r");
      if (ctx.data.counties[p.get("c")]) ctx.state.county = p.get("c");
      if (
        ["winner", "runner", "margin", "turnout", "share"].includes(p.get("m"))
      )
        ctx.state.metric = p.get("m");
      if (["town", "county"].includes(p.get("l"))) ctx.state.level = p.get("l");
      else if (ctx.catalogElection()) ctx.state.level = ctx.catalogElection().type;
      if (
        ["scatter", "hex", "bubble", "ternary", "small"].includes(
          p.get("chart"),
        )
      )
        ctx.state.chart = p.get("chart");
      else if (ctx.isLeg()) ctx.state.chart = "map";
      if (ctx.CFG[ctx.state.e].pres) {
        ctx.state.candidate = ctx
          .rec("00000/000")
          .candidates.some((c) => c.name === p.get("candidate"))
          ? p.get("candidate")
          : ctx.rec("00000/000").candidates[0].name;
        if (p.get("party") === "國民黨") ctx.state.swingParty = "國民黨";
      } else ctx.state.metric = "winner";
      ctx.$("#county-filter").innerHTML =
        '<option value="">全臺縣市</option>' +
        Object.entries(ctx.data.counties)
          .map(
            ([c, n]) => '<option value="' + c + '">' + ctx.esc(n) + "</option>",
          )
          .join("");
      // A chart-only landing does not need a second, invisible SVG map.
      if (ctx.goToProductMode) await new Promise(resolve => setTimeout(resolve,0));
      ctx.updateUI();
      if (ctx.initialBubbles) {
        ctx.initialBubbles = false;
        const epoch=ctx.renderEpoch;
        await new Promise(resolve => setTimeout(resolve,0));
        if (ctx.renderEpoch===epoch) {
          ctx.reflowWorkbenchCanvas(true);
          ctx.presentBubbleWorkspace?.();
          ctx.presentResearchWorkspace?.();
          ctx.syncChartReadout?.();
        }
      }
      // Yield after controls and before constructing the main map.
      if (ctx.goToProductMode && (ctx.dualMode || ctx.state.chart==="map")) {
        await new Promise(resolve => setTimeout(resolve,0));
      }
      if (!ctx.world && (!ctx.goToProductMode || ctx.state.chart==="map" || ctx.dualMode || ctx.isLeg())) ctx.buildMap();
      ctx.canvasLayoutSignature = canvasLayoutSignature();
      const canvasObserver = new ResizeObserver(ctx.scheduleCanvasReflow);
      for (const id of ["map-host", "left-pane-head", "right-pane-head"])
        canvasObserver.observe(ctx.$("#" + id));
      canvasObserver.observe(ctx.$("#chart-options"));
      canvasObserver.observe(ctx.$(".workspace-heading"));
    } catch (e) {
      document.body.classList.remove("loading");
      document.body.setAttribute("aria-busy", "false");
      ctx.$(".toolbar").inert = false;
      ctx.$(".analysis-layout").inert = false;
      ctx.$("#detail-result").innerHTML =
        '<p class="no-data">資料載入失敗，請重新整理。</p>';
      ctx.lastDataError = e;
      ctx.presentProductError?.();
      console.error(e);
    }
  }
  ctx.$("#brush-toggle").onclick = () => {
    ctx.state.brushEnabled = !ctx.state.brushEnabled;
    ctx.updateUI();
  };
  ctx.$("#clear-brush").onclick = () => {
    ctx.state.brushed = [];
    ctx.state.key = "";
    ctx.updateUI();
  };
  ctx.$("#distribution-style").onchange = (ev) => {
    ctx.state.distribution = ev.target.value;
    ctx.drawScatter();
    ctx.updateHash();
  };
  ctx.$("#election").onchange = (ev) => ctx.setElection(ev.target.value);
  ctx.$("#county-filter").onchange = (ev) => {
    ctx.state.brushed = [];
    ctx.state.county = ev.target.value;
    ctx.state.inspection = false;
    ctx.state.key =
      ctx.state.county && !ctx.isLeg() ? ctx.state.county + "/000" : "";
    ctx.updateUI();
    ctx.state.county
      ? ctx.zoomToRegion(ctx.state.county + "/000")
      : ctx.zoomTo(ctx.d3.zoomIdentity);
  };
  ctx.$("#sort").onchange = (ev) => {
    ctx.state.sort = ev.target.value;
    ctx.renderList();
  };
  document.addEventListener("click", (ev) => {
    if (!ev.target.closest(".search-wrap"))
      ctx.$("#search-results").hidden = true;
  });
  ctx.$$("[data-metric]").forEach(
    (b) =>
      (b.onclick = () => {
        ctx.state.metric = b.dataset.metric;
        ctx.updateUI();
      }),
  );
  ctx.chartRequestId=0;
  ctx.selectChart = async (chart, button, distribution) => {
    const request = ++ctx.chartRequestId;
    const feature = ctx.chartFeature(chart);
    if (feature) {
      button?.setAttribute("aria-busy", "true");
      try { await ctx.ensureFeature(feature); }
      catch { return; }
      finally { button?.removeAttribute("aria-busy"); }
      if (request !== ctx.chartRequestId) return;
    }
    ctx.activateViewScope?.(chart);
    if (distribution) ctx.state.distribution = distribution;
    ctx.state.chart = chart;
    ctx.visualScheduler.schedule("chart");
  };
  ctx.$$("button[data-chart]").forEach(
    (button) => (button.onclick = () => ctx.selectChart(button.dataset.chart, button)),
  );
  ctx.$$("[data-level]").forEach(
    (b) =>
      (b.onclick = async () => {
        if (b.dataset.level === "town" && ctx.homeCompact && !(await ctx.ensureHomeTowns?.())) return;
        ctx.state.brushed = [];
        ctx.state.level = b.dataset.level;
        ctx.updateUI();
        if (ctx.state.level === "town" && ctx.homeMapNeedsTowns) {
          ctx.homeMapNeedsTowns = false;
          ctx.buildMap();
        }
      }),
  );
  ctx.$("#candidate-select").onchange = (ev) => {
    if (ctx.state.metric === "swing") ctx.state.swingParty = ev.target.value;
    else {
      if (ev.target.value===ctx.state.otherCandidate) ctx.state.otherCandidate=ctx.state.candidate;
      ctx.state.candidate = ev.target.value;
    }
    ctx.updateUI();
  };
  ctx.$("#labels-toggle").onclick = () => {
    ctx.state.labels = !ctx.state.labels;
    ctx.updateUI();
  };
  ctx.$("#zoom-in").onclick = () =>
    ctx.mapSvg
      .transition()
      .duration(ctx.duration() / 2)
      .call(ctx.zoom.scaleBy, 1.6);
  ctx.$("#zoom-out").onclick = () =>
    ctx.mapSvg
      .transition()
      .duration(ctx.duration() / 2)
      .call(ctx.zoom.scaleBy, 1 / 1.6);
  ctx.$("#zoom-reset").onclick = () => ctx.zoomTo(ctx.d3.zoomIdentity);
  ctx.$("#zoom-selected").onclick = () =>
    ctx.state.key
      ? ctx.zoomToRegion(ctx.state.key)
      : ctx.state.county
        ? ctx.zoomToRegion(ctx.state.county + "/000")
        : ctx.toast("請先選取地區");
  ctx.$("#clear-selection").onclick = ctx.resetSelection;
  ctx.$(".brand").onclick = (ev) => {
    if (ctx.goToProductMode || document.documentElement.dataset.page !== "legacy") return;
    ev.preventDefault();
    ctx.resetSelection();
  };
  ctx.$("#pin").onclick = () => ctx.togglePin();
  ctx.$("#compare-open").onclick = () => ctx.openDrawer("compare");
  ctx.$("#table-open").onclick = () => ctx.openDrawer("table");
  ctx
    .$$("[data-drawer]")
    .forEach((b) => (b.onclick = () => ctx.openDrawer(b.dataset.drawer)));
  ctx.$("#drawer-close").onclick = () => ctx.openDrawer(null);
  ctx.$$("[data-sort]").forEach(
    (b) =>
      (b.onclick = () => {
        ctx.state.sort = b.dataset.sort;
        ctx.$("#sort").value = ctx.state.sort;
        ctx.renderList();
      }),
  );

  document.addEventListener("keydown", (ev) => {
    if (
      ev.ctrlKey ||
      ev.metaKey ||
      ev.target.matches("input,select,textarea") ||
      document.querySelector("dialog[open]")
    )
      return;
    if (ev.key === "/") {
      ev.preventDefault();
      ctx.$("#search").focus();
    }
    if (ev.key === "Escape") {
      ctx.openDrawer(null);
      ctx.$("#search-results").hidden = true;
    }
    if (ev.key === "0") ctx.zoomTo(ctx.d3.zoomIdentity);
    if (ev.key === "+" || ev.key === "=") ctx.$("#zoom-in").click();
    if (ev.key === "-") ctx.$("#zoom-out").click();
  });
}
