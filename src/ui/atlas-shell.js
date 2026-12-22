import { installAtlasComparison } from "./atlas-comparison.js";
import { installAtlasPlate } from "./atlas-plate.js";
import { installAtlasPreviews } from "./atlas-previews.js";
import "../styles/v6-atlas.css";
import {installCartography} from "../geography/atlas-land.js";

export function installAtlasShell(ctx) {
  const { $ } = ctx,
    media = (ctx.atlasDesktop = matchMedia("(min-width:1024px)")),
    body = document.body;
  const tabs = $(".atlas-tabs");
  const info = $("#metric-info");
  info.textContent = "ⓘ";
  info.setAttribute("aria-label", "指標定義");
  $(".map-toolbar").append(info, $("#metric-info-popover"));
  const displayMenu = $(".workspace-more > div");
  $("#source-badge").textContent = "資料來源與邊界";
  displayMenu.prepend($("#download"), $("#image-export"));
  displayMenu.append($("#source-badge"));
  const charts = document.createElement("details");
  charts.className = "stat-view-menu";
  charts.innerHTML = '<summary>統計圖表</summary><div></div>';
  for (const view of ["ternary","small","scatter"]) charts.lastElementChild.append(tabs.querySelector(`[data-chart="${view}"]`));
  charts.addEventListener("click", event => { if (event.target.closest(".view-switch")) charts.open = false; });
  document.addEventListener("pointerdown", event => {
    if (charts.open && !charts.contains(event.target)) charts.open = false;
  });
  tabs.append(charts);
  const nav = (key) => $('[data-workspace="' + key + '"]');
  $(".stage-identity").insertAdjacentHTML(
    "afterbegin",
    '<div class="plate-year"></div>',
  );
  const question = $("#chart-question"), questionHome = question.parentElement;
  const empty = document.createElement("section");
  empty.className = "atlas-empty";
  empty.hidden = true;
  empty.innerHTML =
    '<h2>沒有符合條件的地區</h2><p></p><button type="button">調整條件</button><button type="button">清除篩選</button>';
  const [revise, clear] = empty.querySelectorAll("button");
  revise.onclick = () => ctx.setConditionsOpen(true);
  clear.onclick = () => $("#filter-reset").click();
  $("#map-host").append(empty);
  installCartography(ctx);
  installAtlasPreviews(ctx);
  installAtlasPlate(ctx);
  installAtlasComparison(ctx);
  ctx.setAtlasView = (next, locate = false) => {
    if (!media.matches || !ctx.data) return;
    if (ctx.atlasView !== next) ctx.pushChartRoute = true;
    ctx.atlasView = next;
    ctx.presentAtlasShell();
    window.scrollTo({ top: 0, behavior: "instant" });
    ctx.updateHash();
    if (next === "compare" && locate) ctx.locateAtlasComparison(locate);
    if (next === "plot") {
      ctx.scheduleCanvasReflow();
      ctx.showLinkedReading?.(ctx.records[ctx.state.key]);
    }
  };
  for (const key of ["compare", "explore"])
    nav(key).onclick = (ev) => {
      if (
        ev.ctrlKey ||
        ev.metaKey ||
        ev.shiftKey ||
        !media.matches ||
        !ctx.data
      )
        return;
      ev.preventDefault();
      document.querySelector("#atlas-history-workspace dialog[open]")?.close();
      ctx.setAtlasView(key === "compare" ? "compare" : "plot", !!ctx.state.key);
      if (key === "explore" && ctx.dualMode) $("#dual-view").click();
      if (key === "explore" && ctx.state.chart !== "map")
        $('[data-chart="map"].view-switch').click();
    };
  for (const id of [
    "conditions-open",
    "groups-open",
    "compare-open",
    "brush-toggle",
    "focus-mode",
  ]) {
    $("#" + id)?.addEventListener(
      "click",
      () => {
        if (body.dataset.atlasView === "compare") ctx.setAtlasView("plot");
      },
      true,
    );
  }
  // On a fresh map visit, lead with the Taiwan silhouette. Respect existing
  // bubble deep links (including the former unparameterised ranking layout).
  let bubbleVisited =
    ctx.initialRoute.has("bubble-layout") ||
    ctx.initialRoute.get("chart") === "bubble";
  $(".atlas-tabs").addEventListener(
    "click",
    (ev) => {
      if (
        media.matches &&
        !bubbleVisited &&
        ev.target.closest('[data-chart="bubble"]') &&
        !ctx.dualMode
      ) {
        bubbleVisited = true;
        if (
          !ctx.isLeg() &&
          !ctx.state.county &&
          !ctx.chartOptions.bubbleParty
        ) {
          ctx.chartOptions.bubbleLayout = "county";
          $("#bubble-layout").value = "county";
        }
      }
      if (body.dataset.atlasView === "compare" && ev.target.closest("button"))
        ctx.setAtlasView("plot");
    },
    true,
  );
  ctx.presentAtlasShell = () => {
    const dock = media.matches && ctx.dualMode ? $(".workspace-context") : questionHome;
    if (question.parentElement!==dock) {
      if (dock===questionHome) dock.append(question);
      else dock.prepend(question);
    }
    const compare = media.matches && ctx.atlasView === "compare";
    if (ctx.state.chart === "bubble") bubbleVisited = true;
    if (!media.matches) delete body.dataset.atlasView;
    else body.dataset.atlasView = compare ? "compare" : "plot";
    $("#exploration").inert = compare;
    empty.hidden =
      !media.matches || compare || !body.classList.contains("empty-filter");
    if (!empty.hidden) {
      revise.hidden = body.classList.contains("conditions-open");
      empty.querySelector("p").textContent =
        $(".scope-dsl")?.textContent || "目前範圍沒有符合結果";
    }
    const charts = $(".stat-view-menu");
    if (charts) {
      const available = [...charts.querySelectorAll(".view-switch")].filter(button => !button.disabled);
      charts.hidden = available.length === 0;
      const selected = available.find(button => button.dataset.chart === ctx.state.chart);
      charts.querySelector("summary").textContent = selected ? selected.textContent.trim() : "統計圖表";
      charts.classList.toggle("active", !!selected);
    }
    const current =
      document.querySelector("#referendum-dialog.atlas-history-page[open]") ? "referendum" :
      document.querySelector(".atlas-history-page[open]") ? "history" :
      compare || ["scatter", "ternary"].includes(ctx.state.chart)
        ? "compare"
        : ctx.isLeg() && ctx.state.chart === "small"
          ? "seats"
          : "explore";
    for (const a of ctx.$$(".atlas-nav a")) {
      if (a.dataset.workspace === current)
        a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    const cfg = ctx.CFG[ctx.state.e];
    $(".plate-year").innerHTML = "<b>" + cfg.year + "</b>" + ctx.esc(cfg.title);
    ctx.refreshAtlasPlate();
    if (compare) ctx.renderAtlasComparison();
    ctx.syncAtlasTitle();
  };
  ctx.syncAtlasTitle = () => {
    if (
      !document.querySelector(
        ".atlas-history-page[open],.atlas-study-page[open]",
      )
    )
      document.title =
        (body.dataset.atlasView==="compare"
          ? $("#ac-heading").textContent
          : $("#chart-question").textContent) + "｜臺灣選舉觀測";
  };
  media.addEventListener("change", () => ctx.data && ctx.updateUI());
}
