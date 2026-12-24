import { mapStyles, available, captions, bands } from "../geography/finishes.js";
import { describeScope } from "../data/scope.js";
import { applyPartySymbols } from "../charts/party-symbols.js";

export function installResearch(ctx) {
  const $ = ctx.$;
  ctx.contextCounty = "";
  ctx.groupNames = { a: "A 組", b: "B 組" };
  ctx.mapEncoding = "area";
  ctx.colorMode = "standard";
  ctx.$(".map-source").replaceWith(Object.assign(document.createElement("button"), { id: "source-badge", className: "map-source", textContent: "中選會 · 來源與版本 ↗" }));
  ctx.$("#source-badge").onclick = () => import("./evidence.js").then((m) => m.openEvidence(ctx));
  $(".research-menu-items").insertAdjacentHTML("beforeend", '<div class="research-section"><strong>結果資料</strong><button id="workspace-table-open">目前分析資料表</button></div>');
  $("#workspace-table-open").onclick = () => { ctx.state.drawer = "table"; ctx.updateUI(); };
  $("#metric-popover").insertAdjacentHTML("beforeend", '<div class="map-encoding-switch" role="group" aria-label="地圖表達"><button data-map-encoding="area">版圖</button><button data-map-encoding="margin">勝差</button><button data-map-encoding="symbols">票量</button></div>');
  $("#left-pane-tools").insertAdjacentHTML("beforeend", '<label id="dual-encoding-label">表達<select id="dual-map-encoding"><option value="area">版圖</option><option value="margin">領先政黨與勝差</option><option value="dots">選票點密度</option><option value="peaks">淨領先票柱</option><option value="symbols">票量圓</option></select></label>');
  // Fixed-encoding views temporarily borrow the winner palette. Preserve
  // the analytical metric when returning to an area or proportional map.
  const setEncoding = (encoding) => {
    if (!available(ctx,encoding)) return;
    if (mapStyles[encoding]) {
      if (!mapStyles[ctx.mapEncoding]) ctx.previousMetric = ctx.state.metric;
      ctx.state.metric = "winner";
    } else if (mapStyles[ctx.mapEncoding] && ctx.previousMetric && ctx.canUseMetric(ctx.previousMetric)) {
      ctx.state.metric = ctx.previousMetric;
    }
    ctx.mapEncoding = encoding;
    ctx.updateUI();
  };
  for (const button of ctx.$$('[data-map-encoding]')) button.onclick = () => setEncoding(button.dataset.mapEncoding);
  $("#dual-map-encoding").onchange = (event) => setEncoding(event.target.value);
  const appearance = document.createElement("div");
  appearance.hidden = true;
  appearance.className = "map-appearance";
  appearance.setAttribute("role", "group");
  appearance.setAttribute("aria-label", "地圖樣式");
  appearance.innerHTML = '<span>地圖樣式</span><div class="map-style-options"></div>';
  const mapButtons = Object.entries({
    area: "地形版圖",
    margin: "領先政黨與勝差",
    dots: "選票點密度",
    peaks: "淨領先票柱",
    symbols: "有效票比例圓",
  }).map(([encoding, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.mapStyle = encoding;
    const glyph = {
      area: "M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2ZM7 3v12m6-10v12",
      margin: "M2 15h16M4 11V7m6 4V3m6 8V9",
      dots: "M4 5h.1M9 8h.1M15 4h.1M4 14h.1M12 15h.1M16 11h.1",
      peaks: "M2 17h16M5 17V9h3v8m3 0V3h3v14",
      symbols: "M11 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0M1 12a5 5 0 1 1 10 0 5 5 0 0 1-10 0",
    };
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="'+(encoding==="dots"?3:1.55)+'"><path d="'+glyph[encoding]+'"/></svg>';
    button.title = label;
    button.append(({margin:"勝差",dots:"點密度",peaks:"淨領先票",symbols:"比例圓"})[encoding] || label);
    button.onclick = () => setEncoding(encoding);
    return button;
  });
  appearance.lastElementChild.append(...mapButtons);
  $("#map-host").append(appearance);
  $("#cartography-dialog .cartography-options").insertAdjacentHTML("beforeend", '<label>政黨配色<select id="color-mode"><option value="standard">標準政黨色</option><option value="accessible">高辨識替代色</option></select></label>');
  $("#color-mode").onchange = (event) => {
    ctx.colorMode = event.target.value; ctx.lastNational = ""; ctx.lastDetail = ""; ctx.updateUI();
  };
  $("#chart-options").insertAdjacentHTML("beforeend", '<label id="county-context-control" hidden>縣市對照<select id="county-context"><option value="">全臺背景</option></select></label>');
  $("#right-pane-controls").insertAdjacentHTML("afterend", '<section id="county-context-summary" class="county-context-summary" hidden></section>');
  // The same summary lives in the chart pane in single view, below its measured tools.
  $("#county-context").onchange = (event) => {
    ctx.contextCounty = event.target.value;
    ctx.updateUI();
  };
  $("#groups-panel .group-actions").insertAdjacentHTML("beforebegin", '<div class="group-names"><label>A 名稱<input id="group-name-a" maxlength="24" value="A 組"></label><label>B 名稱<input id="group-name-b" maxlength="24" value="B 組"></label></div>');
  for (const group of ["a", "b"]) $("#group-name-" + group).onchange = (event) => {
    ctx.groupNames[group] = event.target.value.trim().slice(0, 24) || group.toUpperCase() + " 組";
    ctx.updateUI();
  };
  $(".workspace-actions").insertAdjacentHTML("beforeend", '<button id="focus-mode" aria-pressed="false">專注圖表</button>');
  $("#focus-mode").onclick = () => {
    document.body.classList.toggle("focus-mode");
    ctx.presentResearchWorkspace();
    ctx.scheduleCanvasReflow();
    ctx.updateHash();
  };
  ctx.parseResearchRoute = (p) => {
    ctx.contextCounty = ctx.data.counties[p.get("context-county")] ? p.get("context-county") : "";
    ctx.mapEncoding = ["area", "margin", "symbols","dots","peaks"].includes(p.get("map-encoding")) ? p.get("map-encoding") : "area";
    ctx.previousMetric = p.get("area-metric") || "winner";
    ctx.colorMode = p.get("color-mode") === "accessible" ? "accessible" : "standard";
    $("#color-mode").value = ctx.colorMode;
    ctx.groupNames = { a: p.get("group-name-a") || "A 組", b: p.get("group-name-b") || "B 組" };
    document.body.classList.toggle("focus-mode", p.get("focus-mode") === "1");
    for (const group of ["a", "b"]) $("#group-name-" + group).value = ctx.groupNames[group];
  };
  ctx.serializeResearchRoute = (p) => {
    if (ctx.contextCounty) p.set("context-county", ctx.contextCounty);
    if (ctx.mapEncoding !== "area") p.set("map-encoding", ctx.mapEncoding);
    if (mapStyles[ctx.mapEncoding] && ctx.previousMetric && ctx.previousMetric !== "winner") p.set("area-metric",ctx.previousMetric);
    if (ctx.colorMode !== "standard") p.set("color-mode", ctx.colorMode);
    for (const group of ["a", "b"])
      if (ctx.groupNames[group] !== group.toUpperCase() + " 組") p.set("group-name-" + group, ctx.groupNames[group]);
    if (document.body.classList.contains("focus-mode")) p.set("focus-mode", "1");
  };
  let populated = false;
  ctx.presentResearchWorkspace = () => {
    if (!ctx.data) return;
    document.body.dataset.colorMode = ctx.colorMode;
    document.body.dataset.fixedEncoding = String(!!mapStyles[ctx.mapEncoding] && (ctx.state.chart==="map" || ctx.dualMode));
    document.body.dataset.artStyle = ctx.mapEncoding;
    for(const option of $("#dual-map-encoding").options)
      option.hidden=option.disabled=!available(ctx,option.value);
    $("#dual-map-encoding").value = ctx.mapEncoding;
    appearance.hidden = !ctx.atlasDesktop?.matches || ctx.dualMode || ctx.state.chart!=="map" ||
      ctx.isLeg() || ctx.atlasView === "compare" || (ctx.catalogElection() && !ctx.catalogElection().geo);
    for (const button of mapButtons) {
      const encoding = button.dataset.mapStyle;
      button.disabled = button.hidden = !available(ctx, encoding);
      button.setAttribute("aria-pressed", String(encoding === ctx.mapEncoding));
    }
    const label = ["winner","runner"].includes(ctx.state.metric) && !ctx.state.county &&
      !ctx.filterActive && !ctx.state.brushed.length ? "地形版圖" : "區域著色";
    if (mapButtons[0].dataset.label !== label) {
      mapButtons[0].dataset.label = label;
      mapButtons[0].lastChild.textContent = label;
    }
    for (const button of ctx.$$('[data-map-encoding]')) button.classList.toggle("active", button.dataset.mapEncoding === ctx.mapEncoding);
    for (const node of ctx.$$(".map-overlay-key")) node.remove();
    if (ctx.mapEncoding !== "area" && (ctx.dualMode || ctx.state.chart === "map") && !ctx.isLeg()) {
      const legend = ctx.dualMode ? $("#dual-map-legend") : $("#legend"), note = document.createElement("div");
      note.className = "map-overlay-key";
      note.textContent = captions[ctx.mapEncoding] || "圓面積＝有效票 · 底色＝" +
        ((["share","advantage","bivariate"].includes(ctx.state.metric) ? ctx.state.candidate+" " : "") +
          ({winner:"第一名政黨",runner:"第二名政黨",difference:ctx.state.candidate+" − "+ctx.state.otherCandidate}[ctx.state.metric] || ctx.metricDefinition().title));
      if(ctx.mapEncoding==="margin"){
        note.innerHTML='<span>勝差（百分點）</span>';
        const colors=[...new Set(ctx.scoped().map(r=>r.candidates[0]?.party).filter(Boolean))].slice(0,5);
        for(const [i,label] of ["0–<3","3–<8","8–<15","≥15"].entries()){
          const cell=document.createElement("span");
          for(const party of colors){
            const chip=document.createElement("i");
            chip.style.background=ctx.d3.interpolateRgb("#f2f6fc",ctx.color(party))(bands[i]);
            cell.append(chip);
          }
          cell.append(label);note.append(cell);
        }
      }
      if(ctx.mapEncoding==="peaks" && ctx.peakMax) note.textContent+=" · 最高 "+ctx.fmt(ctx.peakMax)+" 票";
      if(ctx.mapEncoding==="dots" && ctx.scoped().length){
        const set=new Map();
        for(const r of ctx.scoped()) for(const c of r.candidates) {
          if (!set.has(c.party)) set.set(c.party,new Set());
          set.get(c.party).add(c.name);
        }
        legend.replaceChildren();
        for(const [party,names] of set){
          const item=document.createElement("span"),dot=document.createElement("i");
          dot.style.background=document.documentElement.dataset.theme==="night" ? ctx.d3.interpolateRgb(ctx.color(party),"#efffff")(.32) : ctx.color(party);item.className="dot-party";item.append(dot,[...names].join("、"));legend.append(item);
        }
      }
      legend.append(note);
    }
    if (!populated) {
      for (const [value, name] of Object.entries(ctx.data.counties))
        $("#county-context").append(new Option(name, value));
      populated = true;
    }
    const active = !ctx.isLeg() && ctx.state.chart === "ternary";
    $("#county-context-control").hidden = !active;
    $("#county-context").value = ctx.contextCounty;
    const head = $("#county-context-summary"),
      target = ctx.dualMode ? $("#right-pane-head") : $("#chart-options");
    if (head.parentElement !== target) target.append(head);
    head.hidden = !active || !ctx.contextCounty;
    if (!head.hidden) {
      const rs = ctx.scoped().filter((r) => r.county === ctx.contextCounty),
        keys = rs.map(ctx.keyOf), result = ctx.groupAggregate(keys),
        national = ctx.records["00000/000"];
      head.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = ctx.data.counties[ctx.contextCounty] + " · " + rs.length + " 地區 · 全臺背景保留";
      head.append(heading);
      const values = document.createElement("div");
      values.className = "context-values";
      for (const candidate of result.candidates) {
        const base = ctx.shareOf(national, candidate.name), item = document.createElement("span");
        item.textContent = candidate.name + " " + (candidate.share == null ? "無資料" : ctx.pct(candidate.share)) +
          (candidate.share == null ? "" : "（全臺 " + ctx.pct(base) + "，" + ctx.sign(candidate.share - base) + "pp）");
        values.append(item);
      }
      head.append(values);
      const actions = document.createElement("div");
      for (const group of ["a", "b"]) {
        const button = document.createElement("button");
        button.textContent = "設為 " + ctx.groupNames[group];
        button.disabled = !keys.length;
        button.onclick = () => {
          const other = group === "a" ? "b" : "a";
          ctx.groupSelection[group] = keys;
          ctx.groupSelection[other] = ctx.groupSelection[other].filter((key) => !keys.includes(key));
          ctx.updateUI();
        };
        actions.append(button);
      }
      const clear = document.createElement("button");
      clear.textContent = "取消縣市對照";
      clear.onclick = () => { ctx.contextCounty = ""; ctx.updateUI(); };
      actions.append(clear);
      head.append(actions);
    }
    for (const node of ctx.$$("#scatter [data-region-key],#scatter [data-region-keys]")) {
      const keys = (node.dataset.regionKeys || node.dataset.regionKey || "").split(","),
        inCounty = keys.some((key) => ctx.records[key]?.county === ctx.contextCounty);
      node.classList.toggle("county-context-active", active && !!ctx.contextCounty && inCounty);
      node.classList.toggle("county-context-muted", active && !!ctx.contextCounty && !inCounty);
    }
    const focused = document.body.classList.contains("focus-mode");
    $("#focus-mode").textContent = focused ? "返回探索" : "專注圖表";
    $("#focus-mode").setAttribute("aria-pressed", String(focused));
    $("#scope-summary").setAttribute("aria-label", describeScope(ctx).kind);
    applyPartySymbols(ctx, $("#scatter"));
    if (ctx.colorMode === "accessible") {
      for (const span of ctx.$$("#legend .legend-parties span,#dual-map-legend .legend-parties span")) {
        const party = ["民進黨", "國民黨", "民眾黨"].find((p) => span.textContent.includes(p)) ||
          ctx.records["00000/000"].candidates.find((c) => span.textContent.includes(c.name))?.party;
        if (party && !span.dataset.partySymbol) { const symbol = party === "民進黨" ? "●" : party === "國民黨" ? "▲" : "■"; span.dataset.partySymbol = party; span.append(" " + symbol); }
      }
      if (["ternary", "scatter"].includes(ctx.state.chart) && !$("#legend .party-symbol-key")) {
        const note = document.createElement("div"); note.className = "legend-foot party-symbol-key";
        note.textContent = "符號：民進黨●／國民黨▲／民眾黨■；相同票量採相同圖形面積。";
        $("#legend").append(note);
      }
    }
    const navigation = $("#ternary-navigation");
    if (navigation && !navigation.hidden) navigation.style.bottom = (ctx.dualMode ? Math.max(72, $("#legend").clientHeight + 22) : 72) + "px";
    ctx.refreshLinkedMarks?.();
  };
}
