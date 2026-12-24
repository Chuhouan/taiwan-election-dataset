import { installAtlasComparison } from "./atlas-comparison.js";
import { installAtlasPlate } from "./atlas-plate.js";
import { installAtlasPreviews } from "./atlas-previews.js";
import { canShowDistribution, distributionViews } from "./workspace.js";
import "../styles/v6-atlas.css";
import { installViewScope } from "./view-scope.js";
import "../styles/view-scope.css";
import {installCartography} from "../geography/atlas-land.js";

export function installAtlasShell(ctx) {
  const { $ } = ctx,
    media = (ctx.atlasDesktop = matchMedia("(min-width:1024px)")),
    body = document.body;
  installViewScope(ctx);
  const tabs = $(".atlas-tabs");
  if(ctx.resultsAnchor) tabs.prepend(ctx.resultsAnchor);
  ctx.flatChartTabs = media;
  for (const button of tabs.querySelectorAll("button[data-chart]")) {
    const label = button.querySelector("span");
    if (!label) continue;
    button.dataset.short = ({map:"地圖",hex:"等格",bubble:"氣泡",ternary:"三方",small:"並列"})[button.dataset.chart] || "";
    button.title = label.textContent;
    const shortLabel = document.createElement("small");
    shortLabel.className = "tool-name";
    shortLabel.setAttribute("aria-hidden","true");
    shortLabel.textContent = button.dataset.short;
    button.append(shortLabel);
  }
  const distributionMenu = document.createElement("details");
  distributionMenu.className = "distribution-menu";
  distributionMenu.hidden = true;
  const distributionSummary = document.createElement("summary");
  const distributionChoices = document.createElement("div");
  distributionChoices.className = "distribution-choices";
  distributionMenu.append(distributionSummary, distributionChoices);
  const displayMenu = $(".workspace-more > div");
  $("#source-badge").textContent = "資料來源與邊界";
  displayMenu.append($("#source-badge"));
  const distributionTabs = distributionViews.map(([mode, label, path]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "view-switch distribution-tab";
    button.dataset.distributionTab = mode;
    button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span>`;
    button.hidden = true;
    button.onclick = () => {
      distributionMenu.open = false;
      distributionSummary.focus({ preventScroll: true });
      ctx.selectChart("scatter", button, mode);
    };
    return button;
  });
  distributionChoices.append(...distributionTabs);
  tabs.append(distributionMenu);
  document.addEventListener("pointerdown", (event) => {
    if (distributionMenu.open && !distributionMenu.contains(event.target)) distributionMenu.open = false;
  });
  distributionMenu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !distributionMenu.open) return;
    distributionMenu.open = false;
    distributionSummary.focus({ preventScroll: true });
  });
  let summaryMode;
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
  let previousTable;
  const tableContext = () => {
    const {e, county, level, key} = ctx.state;
    return JSON.stringify([e, county, level, key, ctx.scoped().map(ctx.keyOf)]);
  };
  ctx.setAtlasView = (next, locate = false) => {
    if (!media.matches || !ctx.data) return;
    if (ctx.atlasView !== next) ctx.pushChartRoute = true;
    if (ctx.atlasView === "compare" && next !== "compare")
      previousTable = {scope: tableContext(), y: window.scrollY};
    const restore = next === "compare" && locate !== "rank" &&
      previousTable && previousTable.scope === tableContext();
    ctx.atlasView = next;
    ctx.presentAtlasShell();
    ctx.presentViewScope?.();
    ctx.presentResearchWorkspace();
    window.scrollTo({ top: restore ? previousTable.y : 0, behavior: "instant" });
    ctx.updateHash();
    if (next === "compare" && locate && !restore) ctx.locateAtlasComparison(locate);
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
  $(".atlas-tabs").addEventListener(
    "click",
    (ev) => {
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
    body.classList.toggle("has-geo-plate", !!ctx.canShow("map") && ctx.catalogElection()?.geo !== false);
    body.dataset.plotType = ctx.state.chart==="scatter"? ctx.state.distribution:ctx.state.chart;
    body.dataset.plotMetric = ctx.state.metric;
    body.dataset.hexLayout = ctx.chartOptions.hexLayout;
    body.dataset.unitLevel = ctx.state.level;
    // Reserve the side rail before measuring the plot, including on a direct load.
    body.dataset.hexRail = String(ctx.state.chart === "hex" && ctx.state.level === "town" &&
      !ctx.state.county && !ctx.isLeg() && ctx.chartOptions.hexLayout === "geo" &&
      !ctx.filterActive && !ctx.state.brushed.length && ctx.scoped().length > 10);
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
    distributionMenu.hidden = !media.matches || !ctx.canShow("scatter");
    if (distributionMenu.hidden) distributionMenu.open = false;
    const selected = ctx.state.chart === "scatter" ? ctx.state.distribution : "";
    if (summaryMode !== selected) {
      summaryMode = selected;
      const [, label, icon] = distributionViews.find(([mode]) => mode === selected) ??
        ["", "分布圖", "M1.5 2V14h13M4 11V8h2v3m1-1V5h2v5m1-2V3h2v5"];
      distributionSummary.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${icon}"/></svg><span>${label}</span>`;
      distributionSummary.classList.toggle("active", !!selected);
      distributionSummary.title = "切換分布圖";
    }
    for (const button of distributionTabs) {
      const mode = button.dataset.distributionTab;
      const available = canShowDistribution(ctx, mode);
      const active = ctx.state.chart === "scatter" && ctx.state.distribution === mode;
      button.hidden = !media.matches || !available;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    const current =
      ctx.openingReferendum ? "referendum" :
      document.querySelector("#referendum-dialog.atlas-history-page[open]") ? "referendum" :
      document.querySelector(".atlas-history-page[open]") ? "history" :
      compare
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
    if(ctx.resultsAnchor){
      const county=ctx.records[ctx.state.key]?.county || ctx.state.county;
      const returns=new URL(ctx.electionReturn);
      if(county && ctx.data.counties[county])returns.searchParams.set("election-region",ctx.data.counties[county]);
      else returns.searchParams.delete("election-region");
      const contest=ctx.records[ctx.state.key]?.catalogContest;
      if(contest)returns.searchParams.set("district",contest.id);
      const key = ctx.state.key?.match(/^(\d{2})(\d{3}):(\d+)[/]/);
      if (ctx.legislatorArchive && key) returns.searchParams.set("district",ctx.legislatorArchive+":"+key[1]+":"+key[2]+":"+key[3]+":000:0000");
      ctx.resultsAnchor.href=returns.href;
    }
    $(".plate-year").innerHTML = "<b>" + cfg.year + "</b>" + ctx.esc(cfg.title);
    const smallName=$("#small-view-tab .tool-name");
    if (smallName) smallName.textContent=ctx.isLeg()?"席位":"並列";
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
          : ctx.CFG[ctx.state.e].year+" · "+ctx.CFG[ctx.state.e].title+" · "+$("#chart-question").textContent) + "｜臺灣選舉觀測";
  };
  media.addEventListener("change", () => ctx.data && ctx.updateUI());
}
