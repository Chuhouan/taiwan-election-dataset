import { canShowDistribution } from "../ui/workspace.js";
/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    syncScatterSettings,
    axisValue,
    prepareStatisticsControls,
    serializeStatisticsRoute,
    parseStatisticsRoute,
  });
  ctx.statsOther = "侯友宜";
  ctx.axes = { x: "turnout", y: "margin", size: "votes", color: "party" };
  ctx.labels = {
    turnout: "投票率（%）",
    margin: "前兩名差距（百分點）",
    share: "候選人得票率（%）",
    votes: "有效票數",
  };
  ctx
    .$(".map-workspace")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="axes-control" class="axes-control" hidden><label>X軸<select id="axis-x"></select></label><label>Y軸<select id="axis-y"></select></label><label>點大小<select id="axis-size"><option value="votes">有效票（面積）</option><option value="fixed">固定大小</option></select></label><label>顏色<select id="axis-color"><option value="party">第一名政黨</option><option value="county">所屬縣市</option></select></label></div>',
    );
  for (const id of ["x", "y"]) {
    ctx.$("#axis-" + id).innerHTML = Object.entries(ctx.labels)
      .map(([v, l]) => '<option value="' + v + '">' + l + "</option>")
      .join("");
    ctx.$("#axis-" + id).value = ctx.axes[id];
  }
  for (const id of Object.keys(ctx.axes))
    ctx.$("#axis-" + id).onchange = (ev) => {
      if (id==="x"||id==="y") ctx.scatterFocus=false;
      ctx.axes[id] = ev.target.value;
      ctx.updateUI();
    };
  ctx
    .$("#axes-control")
    .insertAdjacentHTML(
      "beforeend",
      '<label id="axis-candidate-label" hidden>候選人<select id="axis-candidate"><option>賴清德</option><option>侯友宜</option><option>柯文哲</option></select></label>',
    );
  ctx.$("#axis-candidate").onchange = (ev) => {
    ctx.state.candidate = ev.target.value;
    ctx.updateUI();
  };
  ctx.scatterFocus = false;
  const zoom = document.createElement("button");
  zoom.id = "scatter-focus";
  zoom.hidden = true;
  zoom.type = "button";
  zoom.onclick = () => {
    ctx.scatterFocus = !ctx.scatterFocus;
    ctx.updateUI();
  };
  ctx.$("#axes-control").append(zoom);
  ctx.scatterSettings = {
    xScale: "linear",
    yScale: "linear",
    xMin: "",
    xMax: "",
    yMin: "",
    yMax: "",
    quadrants: true,
    trend: false,
    labels: false,
    brush: false,
    neutral: false,
  };
  ctx
    .$("#axes-control")
    .insertAdjacentHTML(
      "beforeend",
      '<button id="scatter-settings-open">座標與分析設定</button>',
    );
  document.body.insertAdjacentHTML(
    "beforeend",
    '<dialog id="scatter-settings-dialog" class="scatter-settings-dialog"><form id="scatter-settings-form"><div class="filter-title"><h2>散點圖設定</h2><button type="button" id="scatter-settings-close" aria-label="關閉散點設定">×</button></div><p>空白範圍採目前地區的資料範圍。對數軸只顯示正值，保留原始數值讀數。</p><div class="scatter-settings-grid">' +
      ["x", "y"]
        .map(
          (k) =>
            "<fieldset><legend>" +
            k.toUpperCase() +
            ' 軸</legend><label>尺度<select id="scatter-' +
            k +
            'Scale"><option value="linear">線性</option><option value="log">對數（10底）</option></select></label><label>最小值<input id="scatter-' +
            k +
            'Min" type="number" step="any" placeholder="自動"></label><label>最大值<input id="scatter-' +
            k +
            'Max" type="number" step="any" placeholder="自動"></label></fieldset>',
        )
        .join("") +
      '</div><div class="scatter-settings-checks">' +
      [
        ["quadrants", "兩軸中位數／四象限"],
        ["trend", "線性趨勢與 R²（地區等權）"],
        ["labels", "標示目前選取與五個最大地區"],
        ["brush", "開啟框選地區"],
        ["neutral", "中性色；只強調選取地區"],
      ]
        .map(
          ([k, label]) =>
            '<label><input type="checkbox" id="scatter-' +
            k +
            '">' +
            label +
            "</label>",
        )
        .join("") +
      '</div><p id="scatter-settings-error" role="alert"></p><div class="filter-actions"><button type="button" id="scatter-settings-reset">還原自動範圍</button><button type="submit">套用</button></div></form></dialog>',
  );
  function syncScatterSettings() {
    for (const [k, v] of Object.entries(ctx.scatterSettings)) {
      const el = ctx.$("#scatter-" + k);
      if (typeof v === "boolean") el.checked = v;
      else el.value = v;
    }
  }
  ctx.$("#scatter-settings-open").onclick = () => {
    ctx.syncScatterSettings();
    ctx.$("#scatter-settings-error").textContent = "";
    ctx.$("#scatter-settings-dialog").showModal();
  };
  ctx.$("#scatter-settings-close").onclick = () =>
    ctx.$("#scatter-settings-dialog").close();
  ctx.$("#scatter-settings-reset").onclick = () => {
    for (const k of ["xMin", "xMax", "yMin", "yMax"])
      ctx.$("#scatter-" + k).value = "";
    ctx.$("#scatter-xScale").value = "linear";
    ctx.$("#scatter-yScale").value = "linear";
  };
  ctx.$("#scatter-settings-form").onsubmit = (ev) => {
    ev.preventDefault();
    const next = {};
    for (const [k, v] of Object.entries(ctx.scatterSettings))
      next[k] =
        typeof v === "boolean"
          ? ctx.$("#scatter-" + k).checked
          : ctx.$("#scatter-" + k).value;
    for (const k of ["x", "y"]) {
      const lo = next[k + "Min"],
        hi = next[k + "Max"];
      if (lo !== "" && hi !== "" && Number(lo) >= Number(hi)) {
        ctx.$("#scatter-settings-error").textContent =
          k.toUpperCase() + " 軸最小值必須小於最大值";
        return;
      }
      if (
        next[k + "Scale"] === "log" &&
        [lo, hi].some((v) => v !== "" && Number(v) <= 0)
      ) {
        ctx.$("#scatter-settings-error").textContent = "對數軸範圍必須大於0";
        return;
      }
    }
    ctx.scatterFocus=false;
    ctx.scatterSettings = next;
    ctx.$("#scatter-settings-dialog").close();
    ctx.updateUI();
  };
  ctx
    .$("#distribution-filter")
    .insertAdjacentHTML(
      "beforeend",
      '<label id="swarm-neutral-label"><input type="checkbox" id="swarm-neutral">中性色</label>',
    );
  ctx.$("#swarm-neutral").onchange = (ev) => {
    ctx.scatterSettings.neutral = ev.target.checked;
    ctx.updateUI();
  };
  function axisValue(r, field) {
    if (field === "share") return ctx.shareOf(r, ctx.state.candidate);
    if (field === "votes") return r.total;
    if (field === "margin") return ctx.marginOf(r);
    return ctx.turnoutOf(r);
  }
  ctx
    .$("#distribution-style")
    .insertAdjacentHTML(
      "beforeend",
      '<option value="histogram">得票率直方圖</option><option value="ecdf">累積分布 ECDF</option><option value="box">縣市箱線圖</option><option value="dumbbell">候選人啞鈴圖</option>',
    );
  ctx
    .$(".map-workspace")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="stat-template-controls" class="stat-template-controls" hidden><label>候選人 A<select id="stats-candidate"><option>賴清德</option><option>侯友宜</option><option>柯文哲</option></select></label><label id="stats-other-label">候選人 B<select id="stats-other"><option>侯友宜</option><option>賴清德</option><option>柯文哲</option></select></label><label id="stats-order-label" hidden>排序<select id="stats-order"><option value="votes">有效票</option><option value="lead">A − B</option><option value="gap">絕對差距</option></select></label></div>',
    );
  ctx.$("#stats-candidate").onchange = (ev) => {
    ctx.state.candidate = ev.target.value;
    ctx.updateUI();
  };
  ctx.$("#stats-order").onchange = ev => {
    ctx.pairOrder = ev.target.value;
    ctx.updateUI();
  };
  ctx.$("#stats-other").onchange = (ev) => {
    ctx.statsOther = ev.target.value;
    ctx.updateUI();
  };
  ctx.$("#distribution-style").onchange = (ev) => {
    ctx.state.distribution = ev.target.value;
    ctx.updateUI();
  };
  function prepareStatisticsControls() {
    ctx.$("#swarm-neutral-label").hidden =
      ctx.state.chart !== "scatter" || ctx.state.distribution !== "swarm";
    ctx.$("#swarm-neutral").checked = ctx.scatterSettings.neutral;
    const template =
      ["histogram", "ecdf", "box", "dumbbell"].includes(
        ctx.state.distribution,
      ) && !!ctx.hasSharedBallot();
    if (template) {
      const mode = ctx.state.distribution;
      const object=ctx.state.e.startsWith("partylist_")?"政黨":"候選人";
      ctx.$("#stats-candidate").parentNode.firstChild.textContent=object+(mode==="dumbbell"?" A":"");
      ctx.$("#stats-other-label").firstChild.textContent=object+" B";
      ctx.$("#stats-order-label").hidden = mode !== "dumbbell" || !ctx.atlasDesktop?.matches;
      ctx.$("#stats-order").value = ctx.pairOrder || "votes";
      ctx.$("#stats-other-label").hidden = mode !== "dumbbell";
      ctx.$("#relative-control").hidden = true;
    }
    ctx.$("#stat-template-controls").hidden =
      ctx.state.chart !== "scatter" || !template;
    for (const option of ctx.$("#distribution-style").options) {
      option.disabled = !canShowDistribution(ctx, option.value);
      if (option.value === "histogram") option.textContent = ctx.hasSharedBallot() ? "得票率直方圖" : "前兩名差距直方圖";
    }
    if (ctx.state.chart === "scatter" && template)
      ctx.$("#axes-control").hidden = true;
    if (!ctx.hasSharedBallot()) {
      if (ctx.axes.x === "share") ctx.axes.x = ctx.canUseMetric("turnout") ? "turnout" : "votes";
      if (ctx.axes.y === "share") ctx.axes.y = "margin";
      if (ctx.catalogElection() && !ctx.canUseMetric("margin")) ctx.axes.y = ctx.canUseMetric("turnout") ? "turnout" : "votes";
    }
    for (const key of ["x", "y"]) {
      ctx.$("#axis-"+key).querySelector("option[value=turnout]").disabled=!ctx.canUseMetric("turnout");
      ctx.$("#axis-"+key).querySelector("option[value=margin]").disabled=!ctx.canUseMetric("margin");
      ctx.$("#axis-" + key).value = ctx.axes[key];
      ctx.$("#axis-" + key).querySelector("option[value=share]").disabled =
        !ctx.hasSharedBallot();
    }
    ctx.$("#axis-candidate-label").hidden =
      !ctx.hasSharedBallot() ||
      !["share"].some((v) => ctx.axes.x === v || ctx.axes.y === v);
    ctx.$("#axis-candidate-label").firstChild.textContent=ctx.state.e.startsWith("partylist_")?"政黨":"候選人";
    ctx.$("#axis-candidate").value = ctx.state.candidate;
    ctx.$("#axes-control").hidden =
      ctx.state.chart !== "scatter" || ctx.state.distribution !== "scatter";
  }
  function serializeStatisticsRoute(p) {
    for (const [k, v] of Object.entries(ctx.axes)) p.set("axis-" + k, v);
    if (
      !ctx.isLeg() &&
      (ctx.axes.x === "share" ||
        ctx.axes.y === "share" ||
        ["histogram", "ecdf", "box", "dumbbell"].includes(
          ctx.state.distribution,
        ))
    )
      p.set("candidate", ctx.state.candidate);
    if (ctx.state.distribution === "dumbbell") {
      p.set("other", ctx.statsOther);
      if(ctx.pairOrder && ctx.pairOrder!=="votes")p.set("pair-order",ctx.pairOrder);
    }
    if (ctx.state.chart === "scatter" && ctx.scatterFocus) p.set("plot-focus","1");
    if (ctx.state.chart === "scatter")
      for (const [k, v] of Object.entries(ctx.scatterSettings))
        if (v !== "") p.set("plot-" + k, String(v));
  }
  function parseStatisticsRoute(p) {
    ctx.pairOrder=["lead","gap"].includes(p.get("pair-order"))?p.get("pair-order"):"votes";
    ctx.scatterFocus=p.get("plot-focus")==="1";
    ctx.statsOther = ctx.ballotNames().includes(p.get("other"))
      ? p.get("other")
      : ctx.ballotNames()[1] || "";
    for (const k of ["x", "y"])
      ctx.axes[k] = ctx.labels[p.get("axis-" + k)]
        ? p.get("axis-" + k)
        : k === "x"
          ? "turnout"
          : "margin";
    ctx.axes.size = p.get("axis-size") === "fixed" ? "fixed" : "votes";
    ctx.axes.color = p.get("axis-color") === "county" ? "county" : "party";
    for (const k of Object.keys(ctx.axes))
      ctx.$("#axis-" + k).value = ctx.axes[k];
    for (const [k, v] of Object.entries(ctx.scatterSettings)) {
      const raw = p.get("plot-" + k);
      if (typeof v === "boolean")
        ctx.scatterSettings[k] =
          raw == null ? k === "quadrants" : raw === "true";
      else if (k.endsWith("Scale"))
        ctx.scatterSettings[k] = raw === "log" ? "log" : "linear";
      else
        ctx.scatterSettings[k] =
          raw !== null && raw !== "" && Number.isFinite(Number(raw)) ? raw : "";
    }
    for (const k of ["x", "y"]) {
      const lo = ctx.scatterSettings[k + "Min"],
        hi = ctx.scatterSettings[k + "Max"];
      if (
        (lo !== "" && hi !== "" && Number(lo) >= Number(hi)) ||
        (ctx.scatterSettings[k + "Scale"] === "log" &&
          [lo, hi].some((v) => v !== "" && Number(v) <= 0))
      )
        ctx.scatterSettings[k + "Min"] = ctx.scatterSettings[k + "Max"] = "";
    }
  }
}
