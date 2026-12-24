import { capabilitiesFor } from "../core/capabilities.js";

// A scope belongs to an election and a view. Sharing a scope is explicit
// in single views, and automatic only when showing two views side by side.
export function installViewScope(ctx) {
  const $ = ctx.$;
  const storageKey = "atlas-view-scopes-v1";
  let states;
  try {
    states = new Map(JSON.parse(localStorage.getItem(storageKey) || "[]"));
  } catch {
    states = new Map();
  }
  function remember(snapshot = capture()) {
    if (!ctx.data || ctx.dualMode || ctx.atlasView === "compare") return;
    states.set(ctx.state.e + "/" + ctx.state.chart, snapshot);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...states]));
    } catch {
      // Keep the in-page states usable when storage is disabled or full.
    }
  }
  let prior = null;
  const fields = [
    "level",
    "county",
    "key",
    "inspection",
    "metric",
    "candidate",
    "otherCandidate",
    "swingParty",
    "sort",
    "labels",
  ];
  const chartName = (chart) =>
    ({
      map: "地圖",
      hex: "等格",
      bubble: "票數氣泡",
      ternary: "三方競爭",
      small: "候選人並列",
      scatter: "分布圖",
    })[chart];
  const capture = () => ({
    state: Object.fromEntries(fields.map((key) => [key, ctx.state[key]])),
    selected: [...ctx.state.brushed],
    conditions: { ...ctx.filterSpec },
    second: { ...ctx.filterSpec2 },
    relation: ctx.filterInter,
    base: [...ctx.conditionBase],
    groups: { a: [...ctx.groupSelection.a], b: [...ctx.groupSelection.b] },
    filterActive: ctx.filterActive,
    encoding: ctx.mapEncoding,
    areaMetric: ctx.previousMetric,
    contextCounty: ctx.contextCounty,
    previousRange: ctx.previousRange,
  });
  function restore(snapshot) {
    Object.assign(ctx.state, snapshot.state);
    ctx.state.brushed = [...snapshot.selected];
    Object.assign(ctx.filterSpec, snapshot.conditions);
    Object.assign(ctx.filterSpec2, snapshot.second);
    ctx.filterInter = snapshot.relation;
    ctx.conditionBase = [...snapshot.base];
    ctx.groupSelection = {
      a: [...snapshot.groups.a],
      b: [...snapshot.groups.b],
    };
    ctx.conditionHighlight = [];
    ctx.bivariateHighlightCell = "";
    ctx.filterActive = snapshot.filterActive;
    ctx.filterGeography = "";
    ctx.previousRange = snapshot.previousRange || null;
    ctx.lastDetail = "";
    ctx.contextCounty = snapshot.contextCounty || "";
    ctx.setRegionHover?.("");
    document.body.classList.toggle(
      "empty-filter",
      ctx.filterActive && !ctx.state.brushed.length,
    );
    for (const [prefix, spec] of [
      ["filter-", ctx.filterSpec],
      ["filter2-", ctx.filterSpec2],
    ])
      for (const [key, value] of Object.entries(spec))
        $("#" + prefix + key).value = value;
    $("#filter-inter").value = ctx.filterInter;
  }
  function cleanScope(chart) {
    const snap = capture();
    const levels = capabilitiesFor(ctx.state.e).geography.filter(
      (level) => level !== "district",
    );
    const level =
      levels.includes("county") && chart === "hex"
        ? "county"
        : levels.at(-1) || "town";
    Object.assign(snap.state, {
      level,
      county: "",
      key: "",
      inspection: false,
      metric: "winner",
      sort: "margin",
      labels: true,
      candidate: ctx.ballotNames()[0] || "",
    });
    snap.selected = snap.base = [];
    snap.groups = { a: [], b: [] };
    for (const spec of [snap.conditions, snap.second]) {
      for (const key of ["share", "turnout", "margin"]) spec[key] = "";
      spec.logic = "and";
    }
    snap.conditions.mode = "replace";
    snap.conditions.candidate = ctx.ballotNames()[0] || "";
    snap.relation = "or";
    snap.filterActive = false;
    snap.encoding = "area";
    snap.contextCounty = "";
    snap.previousRange = null;
    return snap;
  }
  ctx.activateViewScope = (chart) => {
    if (!ctx.atlasDesktop.matches || ctx.dualMode || chart === ctx.state.chart)
      return;
    const snapshot = capture();
    remember(snapshot);
    prior = { e: ctx.state.e, chart: ctx.state.chart, snapshot };
    const target = states.get(ctx.state.e + "/" + chart) || cleanScope(chart);
    restore(target);
    ctx.mapEncoding = target.encoding;
    ctx.previousMetric = target.areaMetric || "winner";
  };
  const panel = document.createElement("div");
  panel.className = "view-scope-tools";
  panel.innerHTML =
    '<label>範圍 <select aria-label="目前視圖的地區" id="chart-region"></select></label><button type="button" id="take-view-scope" hidden>套用上一視圖範圍</button>';
  $(".analysis-state").append(panel);
  const region = $("#chart-region"),
    copy = $("#take-view-scope");
  const installOptions = () => {
    const options = $("#county-filter").options;
    if (region.dataset.election === ctx.state.e && region.options.length)
      return;
    const counties = new Set(
      Object.values(ctx.records)
        .filter(ctx.valid)
        .map((row) => row.county),
    );
    region.replaceChildren(
      new Option("全臺", ""),
      ...[...options]
        .filter((o) => o.value && counties.has(o.value))
        .map((o) => new Option(o.textContent, o.value)),
    );
    region.dataset.election = ctx.state.e;
  };
  region.onchange = () => {
    if (ctx.atlasView === "compare") return;
    if (
      !ctx.isLeg() &&
      region.value &&
      ctx.state.level === "county" &&
      ctx.groupSelection.a.concat(ctx.groupSelection.b).length
    ) {
      ctx.toast("請先清除 A/B 分組");
      region.value = ctx.state.county;
      return;
    }
    ctx.saveRange();
    ctx.state.county = region.value;
    if (region.value && capabilitiesFor(ctx.state.e).geography.includes("town"))
      ctx.state.level = "town";
    ctx.state.key = "";
    ctx.state.inspection = false;
    ctx.state.brushed = [];
    ctx.conditionBase = [];
    if (ctx.state.chart === "map" && ctx.zoom)
      ctx.zoomTo(ctx.d3.zoomIdentity, false);
    ctx.updateUI();
  };
  ctx.viewSelectionOnMap = async () => {
    if (ctx.dualMode || !ctx.canShow("map")) return;
    const target = states.get(ctx.state.e + "/map");
    if (target?.groups?.a?.length || target?.groups?.b?.length) {
      ctx.toast("請先清除地圖的 A/B 分組");
      return;
    }
    await ctx.selectChart("map");
    if (ctx.state.chart === "map" && prior?.chart === "scatter") copy.click();
  };
  copy.onclick = () => {
    if (!prior || prior.e !== ctx.state.e) return;
    if (ctx.groupSelection.a.length || ctx.groupSelection.b.length) {
      ctx.toast("請先清除目前視圖的 A/B 分組");
      return;
    }
    const current = capture();
    const source = prior.snapshot;
    ctx.saveRange();
    const undo = ctx.previousRange;
    restore({
      ...current,
      state: {
        ...current.state,
        level: source.state.level,
        county: source.state.county,
        key: "",
        inspection: false,
      },
      selected: source.selected,
      conditions: source.conditions,
      second: source.second,
      relation: source.relation,
      base: source.base,
      filterActive: source.filterActive,
      groups: { a: [], b: [] },
    });
    ctx.previousRange = undo;
    ctx.updateUI();
  };
  ctx.presentViewScope = () => {
    panel.hidden =
      !ctx.atlasDesktop.matches ||
      ctx.dualMode ||
      ctx.atlasView === "compare" ||
      (ctx.isLeg() && ctx.state.chart === "small") ||
      (ctx.catalogElection() && !ctx.catalogElection().geo);
    if (panel.hidden) return;
    remember();
    installOptions();
    region.value = ctx.state.county;
    const from =
      prior?.e === ctx.state.e && prior.chart !== ctx.state.chart
        ? prior
        : null;
    copy.hidden = !from;
    if (from) copy.textContent = "沿用" + chartName(from.chart) + "範圍";
  };
}
