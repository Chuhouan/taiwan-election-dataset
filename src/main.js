import "./styles/reframe.css";
import "./styles/precision.css";
import "./styles/glass.css";
import "./styles/studio.css";
const reading = import("./ui/reading-page.js");
import { installStage } from "./ui/stage.js";
import appManifest from "../package.json";
import { selectionTransition } from "./core/selection.js";
import { installSelection } from "./ui/selection.js";
const research = import("./ui/research.js");
import { installSavedViews } from "./ui/saved-views.js";
import { installSearch } from "./ui/search.js";
import { installOutliers } from "./ui/outliers.js";
import { installTheme } from "./ui/theme.js";
const productPage = import("./ui/product-page.js");
import { installLanguage } from "./ui/language.js";
import { install as service0 } from "./geography/map.js";
import { install as service1 } from "./data/selectors.js";
import { install as service2 } from "./data/derived.js";
import * as d3 from "./vendor-d3.js";
import * as topojson from "topojson-client";
import { createScheduler } from "./core/dispatcher.js";
import { createContext } from "./core/context.js";
import * as metrics from "./data/metrics.js";
import { cameraFromRoute } from "./core/router.js";
import { loadJSON } from "./data/loaders.js";
import { installLazyFeatures } from "./features/lazy.js";
import "./styles/tokens.css";
import "./styles/style.css";
import "./styles/workbench.css";
import "./styles/system.css";
import "./styles/views-finish.css";
import "./styles/reading-page.css";
import "./styles/workspace-panels.css";
import "./styles/stage.css";
import "./styles/night.css";
import "./styles/product.css";
import "./styles/atlas.css";
import "./styles/result-cover.css";
import "./styles/desktop-type.css";
import "./styles/desktop-polish.css";
if (__ATLAS_MAINLAND__) import("./styles/mainland-mobile.css");
import { installWorkspace } from "./ui/workspace.js";
import { install as install0 } from "./modules/views.js";
import { install as install1 } from "./modules/app.js";
import { install as install2 } from "./modules/workbench.js";
import { install as install3 } from "./modules/navigation.js";
import { install as install4 } from "./modules/analysis.js";
import { install as install5 } from "./modules/parliament.js";
import { install as install7 } from "./modules/statistics.js";
import { install as install8 } from "./modules/contribution.js";
import { install as install9 } from "./ui/region-list.js";
import { install as install10 } from "./modules/sources.js";
import { install as install11 } from "./modules/chart-settings.js";
import { install as install12 } from "./ui/accessibility.js";
import { install as install13 } from "./modules/districts.js";
import { install as install14 } from "./ui/toolbar.js";
import { install as install15 } from "./modules/spatial-metrics.js";
const ctx = createContext({
  applicationVersion: appManifest.version,
  d3,
  topojson,
  loadJSON,
  metrics,
  cameraFromRoute,
  createScheduler,
  selectionTransition,
});
if (document.documentElement.dataset.page === "about") {
  const here = new URL(location.href);
  const route = new URL("explore/", document.baseURI);
  for (const [key, value] of here.searchParams) {
    if (key !== "register") route.searchParams.set(key, value);
  }
  if (here.searchParams.has("ballot")) route.searchParams.set("referendum", "1");
  else {
    const record = here.searchParams.get("register");
    if (record && record !== "all") route.searchParams.set("contest", record);
    else route.searchParams.set("choose-election", "1");
  }
  location.replace(route);
}
const publicHomepage = document.documentElement.dataset.page === "home";
const desktop = document.documentElement.dataset.page === "explore"
    ? Promise.all([import("./ui/workspace-dock.js"), import("./ui/desktop-experience.js"), import("./ui/atlas-shell.js"), import("./ui/study-page.js")])
    : null;
installTheme();
installLazyFeatures(ctx);
install0(ctx);
install1(ctx);
install2(ctx);
install3(ctx);
install4(ctx);
install5(ctx);
install7(ctx);
if (publicHomepage) await new Promise((resume) => setTimeout(resume, 0));
install8(ctx);
install9(ctx);
install10(ctx);
install11(ctx);
install12(ctx);
install13(ctx);
install14(ctx);
install15(ctx);
service0(ctx);
service1(ctx);
service2(ctx);

ctx.mountLazyLaunchers();
installWorkspace(ctx);
installStage(ctx);
(await reading).installReadingPage(ctx);
installSelection(ctx);
(await research).installResearch(ctx);
installSavedViews(ctx);
installSearch(ctx);
installOutliers(ctx);
if (desktop) (await desktop)[3].installStudyPages(ctx);
(await productPage).installProductPage(ctx);
const language = installLanguage(ctx);
await language;
delete document.documentElement.dataset.languageLoading;
if (document.documentElement.dataset.page !== "legacy")
  import("./ui/knowledge.js").then(({ installKnowledge }) => installKnowledge(ctx));
if (document.documentElement.dataset.page !== "about") {
  const dedicated = !publicHomepage && await (await import("./ui/election-entry.js")).showElectionEntry(ctx);
  if (!dedicated) {
    if (!publicHomepage) {
      const { install } = await import("./charts/units.js");
      install(ctx);
    }
    const { installVisualMotion } = await import("./ui/visual-motion.js");
    installVisualMotion(ctx);
    await ctx.ensureRouteFeatures();
    if (!publicHomepage) {
      const { installChartCaptions } = await import("./ui/chart-captions.js");
      installChartCaptions(ctx);
    }
    if (desktop) {
      const [{ installWorkspaceDock }, { installDesktopExperience }, { installAtlasShell }] = await desktop;
      installWorkspaceDock(ctx);
      installDesktopExperience(ctx);
      installAtlasShell(ctx);
    }
    const route = new URLSearchParams(location.search);
    ctx.openingReferendum = route.has("referendum") || route.has("ballot");
    await ctx.init();
    if (ctx.openingReferendum) {
      await ctx.restoreReferendumRoute?.();
      ctx.openingReferendum = false;
    }
    if (document.documentElement.dataset.mode === "filter" && ctx.data && ctx.canFilter() &&
        !ctx.state.drawer && ctx.$("#groups-panel").hidden)
      ctx.setConditionsOpen(true);
  }
}
ctx.presentPageArrival?.();
delete document.documentElement.dataset.bootLayout;
ctx.store.commit();
if (new URLSearchParams(location.search).get("qa") === "release")
  import("./features/qa.js").then((m) => m.install(ctx));

if (document.documentElement.dataset.page !== "legacy")
  import("./ui/liquid-glass.js").catch(() => { /* keep the static glass finish */ });
