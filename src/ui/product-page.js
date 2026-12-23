import { productAddress, productMode, productQuery, readRoute } from "../core/product-route.js";
import { capabilityNote, electionCapabilities, capabilitiesFor, catalogId } from "../core/capabilities.js";
import "../styles/recording-revision.css";
import "../styles/desktop-feedback.css";
import { installCover } from "./result-cover.js";

const pageNames = { map: "地圖探索", chart: "圖表比較", history: "歷史與席次", filter: "條件與 A/B" };

export function installProductPage(ctx) {
  const root = document.documentElement;
  const page = root.dataset.page;
  if (page === "legacy") return;
  const $ = ctx.$;
  const detailHeading = $("#detail-title");
  const regionalHeading = document.createElement("h2");
  regionalHeading.id = detailHeading.id;
  regionalHeading.textContent = detailHeading.textContent;
  detailHeading.replaceWith(regionalHeading);
  const mainLink = $("#product-main-link");
  const url = (path, params) => {
    const target = new URL(path, document.baseURI).href;
    return params ? productAddress(target, params) : target;
  };
  const exploreURL = (mode, patch = {}) => {
    const params = new URLSearchParams(ctx.data ? ctx.routeString().slice(1) : readRoute());
    for (const [key, value] of Object.entries(patch)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return url("explore/", productQuery(params, "explore", mode));
  };
  $(".brand").href = url("./");
  $(".brand").setAttribute("aria-label","返回首頁");
  $(".brand").title = "返回首頁";
  mainLink.href = page === "home" ? exploreURL("map") : url("./");
  if (page !== "home") mainLink.textContent = "返回首頁";
  const title = "臺灣選舉觀測";
  const heading = page === "about" ? "資料與方法" : page === "explore" ? pageNames[productMode()] : "";
  document.title = heading ? heading + "｜" + title : title;
  $(".brand b").textContent = title;
  const nav = document.createElement("div");
  nav.className = "atlas-nav";
  nav.setAttribute("role","navigation");
  nav.setAttribute("aria-label","全站導覽");
  const q=new URLSearchParams(readRoute());
  const activePage=page!=="explore" ? page : q.has("referendum") ? "referendum" :
    q.get("mode")==="history" ? "history" : q.get("view")==="compare" ? "compare" :
    q.get("chamber")==="1" || (q.get("e")==="legislator" && q.get("chart")==="small") ? "seats" : page;
  for (const [key,label,path] of [
    ["home","首頁","./"],["explore","選舉版圖","explore/"],
    ["compare","地區分析","explore/?view=compare&l=county"],
    ["history","歷屆比較","explore/?mode=history&national-history=2024"],
    ["seats","議會席次","explore/?e=legislator&results=1&chamber=1"],
    ["referendum","公投與複決","explore/?referendum=1"],
    ["about","資料與方法","about/"],
  ]) {
    const link = document.createElement("a");
    link.href = url(path);
    link.textContent = label;
    link.dataset.workspace=key;
    if (key === activePage) link.setAttribute("aria-current","page");
    if (key === "referendum" && page === "explore") link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || ctx.resultPage) return;
      event.preventDefault();
      ctx.openReferendumPage();
    };
    if (key === "history" && page === "explore") {
      link.onclick = event => {
        if (event.metaKey || event.ctrlKey || !ctx.data) return;
        event.preventDefault();
        const r = ctx.records[ctx.state.key];
        if (r?.town === "000" && !$("#inspection-history")?.hidden && $("#inspection-history")) {
          $("#inspection-history").click();
        } else ctx.openNationalHistory();
      };
    }
    nav.append(link);
  }
  $(".brand").after(nav);
  const election = $("#election");
  const lookup = document.createElement("button");
  lookup.type = "button";
  lookup.className = "election-lookup";
  lookup.textContent = "切換選舉";
  lookup.setAttribute("aria-label", "按類型、年份或地區查找所有選舉");
  election.after(lookup);
  lookup.classList.add("election-current");
  lookup.setAttribute("aria-haspopup","dialog");
  const currentElection = lookup;
  let electionLabel;
  function refreshElectionLabel() {
    const label = election.selectedOptions[0]?.textContent || "選擇選舉";
    if (label === electionLabel) return;
    electionLabel = label;
    currentElection.textContent = label;
    currentElection.title = label;
  }
  const labelObserver = new MutationObserver(refreshElectionLabel);
  labelObserver.observe(election, {subtree:true,childList:true,characterData:true});
  election.addEventListener("change",refreshElectionLabel);
  ctx.refreshElectionLabel = refreshElectionLabel;
  refreshElectionLabel();
  import("./election-picker.js").then(({installElectionPicker}) => installElectionPicker(ctx, lookup, page));
  ctx.directoryReady = ctx.electionIndex().then(index => {
    const current=election.value;
    election.replaceChildren();
    for (const type of [...new Set(index.map(entry=>entry.workbench.type))]) {
      const group = document.createElement("optgroup");
      group.label = type;
      for (const entry of index.filter(item=>item.workbench.type===type))
        group.append(new Option((entry.kind==="改選" ? entry.date.slice(0,4) : entry.date) + " · " + entry.workbench.title, entry.workbench.election || catalogId(entry.id)));
      if (group.children.length) election.append(group);
    }
    election.value = page==="explore" ? ctx.state.e : current;
    refreshElectionLabel();
  }).catch(() => {});
  if (page !== "explore") import("../styles/v6-atlas.css");
  $("#theme-toggle").title = "切換日間與夜間配色";
  if (page !== "about") {
    $("#theme-toggle").before($(".search-wrap"));
    $("#search").placeholder = matchMedia("(min-width:1024px) and (max-width:1100px)").matches ? "搜尋地區" : "搜尋地區、候選人";
  }
  if (page === "explore") $(".search-wrap").before($(".election-select"));
  else if (page === "home") {
    const desktop = matchMedia("(min-width: 1024px)");
    const positionElection = () => {
      if (desktop.matches) $(".search-wrap").before($(".election-select"));
      else $(".home-kicker").prepend($(".election-select"));
    };
    positionElection();
    desktop.addEventListener("change", positionElection);
    const cover = installCover(ctx, desktop);
    $("#election").onchange = event => {
      const e = event.target.value;
      if (cover?.choose(e)) return;
      event.target.value = "president";
      if (e !== "president") location.assign(url("explore/", new URLSearchParams({e})));
    };
    $("#search").addEventListener("focus", async () => {
      if (cover?.historical()) {
        try { await ctx.ensureHistory(); }
        catch { ctx.toast("歷屆鄉鎮資料未能載入"); }
        if ($("#search").value) $("#search").oninput();
        return;
      }
      if (ctx.homeCompact && await ctx.ensureHomeTowns() && $("#search").value) $("#search").oninput();
    });
    ctx.openSearchRegion = r => location.assign(exploreURL("map",{
      e:cover?.historical() || "president", l:r.town==="000"?"county":"town", r:ctx.keyOf(r), inspect:"1", detail:desktop.matches?"0":"1", camera:null
    }));
    ctx.openSearchCandidate = c => location.assign(exploreURL("map",{e:cover?.historical() || "president",m:"share", candidate:c.name, r:null, inspect:null}));
    $(".home-kpis").insertAdjacentHTML("afterend", '<div class="home-actions"><a href="'+url("explore/?mode=history&national-history=2024")+'">看歷屆變化　↗</a></div>');
    $(".home-actions").prepend(mainLink);
    mainLink.textContent = "探索鄉鎮市區　→";
  }
  $(".brand > span").textContent = "TAIWAN ELECTION DATA ATLAS";
  $(".app-header").insertAdjacentHTML("afterend", '<div class="desktop-note" role="status">分析介面適用於寬度 1024 像素以上的視窗。</div>');
  ctx.presentPageArrival = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !document.referrer) return;
    const previous = new URL(document.referrer);
    const basePath = new URL("./", document.baseURI).pathname;
    if (previous.origin !== location.origin || ![basePath, basePath + "explore/"].includes(previous.pathname) ||
        previous.pathname === location.pathname || page === "about" ||
        performance.getEntriesByType("navigation")[0]?.type !== "navigate") return;
    requestAnimationFrame(() => {
      $(".analysis-layout").animate([{ opacity: 0.72 }, { opacity: 1 }],
        { duration: 420, easing: "cubic-bezier(.22,.61,.36,1)", id: "atlas-page-enter" });
    });
  };

  function showLoadError(status) {
    status.replaceChildren(document.createTextNode("地圖資料載入失敗。 "));
    const retry = document.createElement("button");
    retry.textContent = "重試載入資料";
    retry.onclick = () => {
      status.textContent = "正在重試載入資料…";
      ctx.init();
    };
    status.append(retry);
    if (import.meta.env.DEV && ctx.lastDataError) {
      const detail = document.createElement("small");
      detail.textContent = ctx.lastDataError.message;
      status.append(detail);
    }
    status.hidden = false;
  }

  if (page === "about") {
    document.body.classList.remove("loading");
    document.body.setAttribute("aria-busy", "false");
    $(".app-header").insertAdjacentHTML("afterend", `
      <main class="atlas-about">
        <div class="reference-origin">
        <h1>資料與方法</h1>
        <section><h2>原始資料與授權</h2>
          <p><a href="${url("party-art/SOURCES.md")}">政黨標章與圈選章來源 ↗</a><a href="${url("candidate-art/SOURCES.md")}">人物肖像來源 ↗</a><a class="desktop-font-source" hidden href="${url("type/LICENSE.txt")}">桌面字型來源與授權 ↗</a></p>
          <details class="coverage-table"><summary>封面影像授權</summary>
    <p><a href="https://commons.wikimedia.org/wiki/File:Lee_Teng-hui_official_portrait.png">李登輝官方肖像</a> · 李登輝基金會 · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>。封面肖像經縮放、遮罩及調色。眼神跟隨滑鼠為網頁互動效果，原照為靜態照片。</p>
    <p>總統府 · 政府網站資料開放宣告（各原圖附授權）<br>
    <a href="https://commons.wikimedia.org/wiki/File:陳水扁總統.jpg">陳水扁</a>、<a href="https://commons.wikimedia.org/wiki/File:蔡英文官方元首肖像照.png">蔡英文</a>、<a href="https://commons.wikimedia.org/wiki/File:賴清德總統.jpg">賴清德（駐日代表處）</a>、<a href="https://commons.wikimedia.org/wiki/File:Ma_Ying-jeou_MOFA_Presidential_Portrait_2008.png">馬英九（外交部）</a>。</p>
    <p><a href="https://commons.wikimedia.org/wiki/File:Presidential_office_building_(Taipei,_Taiwan_2017)_(38638559425).jpg">Presidential office building (Taipei, Taiwan 2017)</a> · Paul Arps · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>，裁切、灰階及網點處理。</p>
          </details>
          <details class="coverage-table"><summary>收錄範圍、欄位與統計例外</summary>
            <table><thead><tr><th>選舉</th><th>資料層級與限制</th></tr></thead><tbody>
            <tr><td>2004 總統</td><td>臺東縣 15 鄉鎮採鄉鎮原表，逐組與村里加總及投票概況核對。投開票所歸屬有差異，不用於這些地區的彙總。</td></tr>
            <tr><td>2008 政黨票</td><td>367 鄉鎮有得票資料。投票數、無效票及選舉人數未提供，投票率不計算，下載留空。</td></tr>
            <tr><td>2022 縣市長</td><td>22 縣市、368 鄉鎮市區，納入 <a href="${url("explore/?mode=history&archive=a2677522590ddf3&archive-year=2022")}">嘉義市 12 月 18 日重行選舉 ↗</a>。</td></tr>
            <tr><td>歷屆地圖</td><td>依名稱及改制沿革對應現行範圍，包括臺南市中區、西區合併。僅供定位，未核驗鄉鎮界不作跨屆差值。</td></tr>
            </tbody></table><a href="${url("elections-history.json")}">歷屆原值與核對記錄 JSON ↗</a></details>
          <div id="about-evidence" aria-live="polite">讀取資料版本…</div>
          <p><a href="https://db.cec.gov.tw/" target="_blank" rel="noopener">中央選舉委員會選舉資料庫 ↗</a><a href="https://github.com/Chuhouan/taiwan-election-dataset" target="_blank" rel="noopener">原始資料與程式 ↗</a></p>
        </section>
        </div>
        <section class="reference-index"><h2>統計口徑</h2>
          <div class="reference-formulas">
          <details open><summary>得票率與投票率</summary><dl><dt>候選人得票率</dt><dd>候選人得票數 ÷ 該項投票的有效票。政黨票另有自己的有效票總數。</dd><dt>投票率</dt><dd>投票數（有效票加無效票）÷ 選舉人數。缺任一數值則留空。</dd></dl></details>
          <details><summary>票數差與百分點</summary><p>40% 與 35% 相差 5 個百分點。票數差另以兩方原始票數相減。兩個地區合計得票率時，先加總各地票數與有效票，再相除。</p></details>
          <details><summary>當選、領先與席位</summary><p>地圖的領先者是該地票數最高者。圈選章依公告當選名單標示。議席圖的一點代表一席，依改選當日結果排列。席次占比的分母是該圖所列席次。</p></details>
          <details><summary>跨屆地區比較</summary><p>比較表標明使用的行政區範圍。只有可對應的地區才計算差值。未提名和缺少原始表的情況分開標記。</p></details>
          <details><summary>公投同意率與法定門檻</summary><p>同意率＝同意票 ÷ 有效票。門檻如採投票權人數，分母含未投票者。各縣市只顯示本地票數，通過與否以全案公告為準。</p></details>
          <details><summary>分析範圍與固定查看</summary><p>分析範圍會改變合計和統計圖。固定查看只顯示指定地區的詳情。條件高亮保留原範圍。</p></details>
          </div></section>
      </main>`);
    import("./atlas-library.js").then(({installAtlasLibrary})=>installAtlasLibrary(ctx));
    ctx.loadJSON("metadata.json").then((metadata) => {
      $("#about-evidence").textContent = "資料整理 " + metadata.data_updated_at +
        " · 行政區圖資 " + metadata.boundary_version.administrative + " · " + metadata.verification_status;
    }).catch(() => { $("#about-evidence").textContent = "資料版本載入失敗。"; });
    return;
  }

  if (page === "explore") {
    $(".app-header").insertAdjacentHTML("afterend", `
      <section class="atlas-modes">
        <h1 class="sr-only">分析台</h1>
        <nav aria-label="分析台模式">
          ${Object.entries(pageNames).map(([key, label]) =>
            '<a data-product-mode="' + key + '">' + label + '</a>').join("")}
        </nav>
        <a href="${url("about/")}">資料來源與術語 ↗</a>
      </section>`);
    root.dataset.mode = productMode();
    $(".map-workspace").insertAdjacentHTML("beforeend", '<div class="home-map-status" id="workspace-load-error" role="status" hidden></div>');
    ctx.presentProductError = () => showLoadError($("#workspace-load-error"));
    $("#copy-link").insertAdjacentHTML("afterend", '<button type="button" id="copy-summary" title="複製目前選舉、圖表與分析範圍的文字摘要">複製摘要</button>');
    $("#copy-summary").onclick = async () => {
      if (!ctx.data) return;
      const summary = ctx.shareSummary();
      try {
        await navigator.clipboard.writeText(__ATLAS_MAINLAND__ ? ctx.editionText(summary) : summary);
        ctx.toast("已複製分析摘要");
      } catch {
        ctx.toast(summary);
      }
    };
    $(".atlas-modes").insertAdjacentHTML("afterend", `
      <section class="atlas-mode-tools">
        <div data-mode-tools="history">
          <button type="button" id="product-history-president">歷屆總統結果</button>
          <button type="button" id="product-history-seats">立委席次組成</button>
          <button type="button" id="product-history-counties">縣市歷史比較</button>
        </div>
        <div data-mode-tools="filter">
          <button type="button" id="product-conditions">編輯條件</button>
          <button type="button" id="product-groups">比較 A/B 分組</button>
          <span id="product-condition-status"></span>
        </div>
        <p id="product-capability-note"></p>
      </section>`);
    $("#product-history-president").onclick = () => ctx.openNationalHistory();
    $("#product-history-seats").onclick = () => location.assign(exploreURL("history", {
      e: "legislator", chart: "small", r: null, inspect: null, c: null, dual: null,
      "national-history": null, "history-region": null, archive: null,
    }));
    $("#product-history-counties").onclick = () => ctx.openCountyHistory();
    $("#product-conditions").onclick = () => $("#conditions-open").click();
    $("#product-groups").onclick = () => $("#groups-open").click();
    ctx.goToProductMode = (mode, patch) => location.assign(exploreURL(mode, patch));
    $(".research-menu-items").insertAdjacentHTML("beforeend", '<div class="research-section"><strong>圖形比較</strong><button type="button" id="product-parallel">並列比較</button></div>');
    $("#product-parallel").onclick = () => ctx.goToProductMode("chart", { chart: "small" });
    ctx.presentProductPage = () => {
      $("#workspace-load-error").hidden = true;
      const current = productMode();
      for (const link of ctx.$$("[data-product-mode]")) {
        const mode = link.dataset.productMode;
        const election = ctx.state.e;
        const patch = mode === "chart" ? { chart: ctx.state.chart === "map" ? ctx.defaultChart() : ctx.state.chart }
          : mode === "history" ? election === "legislator" ? { chart: "small", dual: null } : { "national-history": "2024", dual: null }
            : { chart: "map", dual: null, "national-history": null, "history-region": null, "parliament-history": null, archive: null };
        link.href = exploreURL(mode, patch);
        if (mode === current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      $(".research-menu #research-summary").textContent = "更多分析";
      const capabilities = capabilitiesFor(ctx.state.e);
      $("#product-capability-note").textContent = capabilityNote(ctx.state.e);
      $("#product-capability-note").hidden = !ctx.isLeg();
      $("#product-parallel").disabled = !ctx.canShow("small") || ctx.isLeg();
      for (const id of ["product-conditions", "product-groups"]) {
        $("#" + id).disabled = !capabilities.conditions;
        $("#" + id).title = capabilities.conditions ? "" : "此工具適用於總統選舉的共同候選人結果。";
      }
      $("#product-condition-status").textContent = ctx.hasConditions()
        ? ctx.$("#filter-summary").textContent : "設定條件縮小範圍，或用 A/B 比較兩組地區。";
      if (ctx.state.chart === "map" && (!ctx.filterActive || ctx.state.brushed.length))
        showMapReadoutKey();
    };
    return;
  }

  const stage = $(".map-workspace");
  stage.setAttribute("aria-label", "全國選舉版圖");
  stage.insertAdjacentHTML("afterbegin", '<p class="home-map-label"><span><strong id="home-map-title">各縣市第一名</strong></span><span>顏色代表第一名政黨 · <a id="home-map-votes">按票數看 ↗</a></span></p>');
  stage.insertAdjacentHTML("beforeend", '<div id="home-map-status" class="home-map-status" role="status">正在載入縣市版圖…</div>');
  $(".detail-sidebar").insertAdjacentHTML("beforeend", `
    <div class="home-detail-actions">
      <a id="home-detail-explore">在分析台打開 →</a>
      <button type="button" id="home-detail-close">關閉</button>
    </div>
    <div id="home-detail-towns"></div>`);
  $(".analysis-layout").insertAdjacentHTML("afterend", `
    <section class="home-discover" aria-labelledby="home-discover-title">
      <p class="home-kicker">2024　／　總統選舉</p>
      <h2 id="home-discover-title">從一個問題開始</h2>
      <div class="home-discover-grid">
        <a data-home-discover="closest"><span>01 · 競爭</span><strong>哪裡競爭最接近？</strong><p id="home-closest"></p><small>查看地區結果 ↗</small></a>
        <a data-home-discover="distribution"><span>02 · 三方</span><strong>哪裡最接近三方均勢？</strong><p id="home-ternary-preview"></p><small>在三方圖查看 ↗</small></a>
        <a data-home-discover="votes"><span>03 · 規模</span><strong>選票集中在哪些地方？</strong><p id="home-votes-preview"></p><small>比較有效票規模 ↗</small></a>
        <a data-home-discover="history" href="#home-change"><span>04 · 歷史</span><strong>與上一屆差了多少？</strong><p id="home-change-preview">比較 2020 與 2024 年的全國結果。</p><small>查看原值及可比縣市變化 ↗</small></a>
      </div>
      <p><a id="home-place-preview" href="#home-place">查看行政類型對照 ↓</a></p>
      <details id="home-close-races"><summary>本屆前十個最接近的鄉鎮</summary><ol></ol></details>
      <div id="home-evidence"></div>
      <footer><span id="home-geographic-result"></span><a href="${url("about/")}">關於本網 · 資料來源與術語 ↗</a></footer>
    </section>`);
  import("./home-observation.js").then(({ installHomeObservation }) => {
    installHomeObservation(ctx);
    ctx.presentHomeObservation();
  });
  $(".home-discover footer").before($(".home-source"), $(".home-how"));
  const homeStatus = $("#home-map-status");
  function showMapReadoutKey() {
    const legend = $("#legend");
    const filtered = ctx.filterActive || ctx.state.brushed.length > 0;
    if (filtered && !legend.querySelector(".key-excluded"))
      legend.insertAdjacentHTML("beforeend", '<span class="key-excluded">已排除</span>');
    if (!filtered) legend.querySelector(".key-excluded")?.remove();
  }
  const closeDetails = () => {
    ctx.clearInspection();
    ctx.state.county = "";
    document.body.classList.add("detail-closed");
    ctx.updateUI();
  };
  $("#home-detail-close").onclick = closeDetails;
  $("#map").addEventListener("click", (event) => {
    if (event.target === $("#map") && ctx.state.key) closeDetails();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && ctx.state.key && !$(".knowledge-popover")?.open)
      closeDetails();
  });
  ctx.presentProductError = () => showLoadError(homeStatus);

  let townsRequest;
  ctx.ensureHomeTowns = async () => {
    if (!ctx.homeCompact) return true;
    if (!townsRequest) townsRequest = Promise.all([
      ctx.loadJSON("data.json"), ctx.loadJSON("towns-lod0.json"),
    ]).then(([data, topology]) => {
      ctx.data = { ...ctx.data, ...data };
      ctx.records = data[ctx.state.e];
      ctx.topology = topology;
      ctx.counties = ctx.topojson.feature(topology, topology.objects.counties).features;
      ctx.towns = ctx.topojson.feature(topology, topology.objects.towns).features;
      ctx.lodFeatures[0] = new Map([...ctx.counties, ...ctx.towns].map((feature) => [ctx.geoKey(feature), feature]));
      ctx.homeCompact = false;
      ctx.homeMapNeedsTowns = true;
      return true;
    }).catch(() => {
      townsRequest = null;
      ctx.presentProductError();
      return false;
    });
    return townsRequest;
  };
  let renderedDetail;
  function showTowns(row) {
    const host = $("#home-detail-towns");
    host.replaceChildren();
    if (!row || row.town !== "000") return;
    const list = document.createElement("details");
    const caption = document.createElement("summary");
    caption.textContent = "查看轄內鄉鎮市區";
    list.append(caption);
    host.append(list);
    list.ontoggle = async () => {
      if (!list.open || list.dataset.status) return;
      list.dataset.status = "loading";
      const entries = list.querySelector("ul") || document.createElement("ul");
      entries.textContent = "載入鄉鎮結果…";
      list.append(entries);
      if (!(await ctx.ensureHomeTowns())) {
        delete list.dataset.status;
        entries.textContent = "載入失敗，請重新開啟。";
        return;
      }
      list.dataset.status = "ready";
      entries.replaceChildren();
      for (const entry of Object.values(ctx.records).filter((r) => ctx.valid(r) && r.county === row.county && r.town !== "000")) {
        const li = document.createElement("li");
        const button = document.createElement("button");
        button.textContent = entry.name + " · " + entry.candidates[0].name + " " + ctx.pct(100 * entry.candidates[0].votes / entry.total);
        button.onclick = () => {
          ctx.state.level = "town";
          ctx.selectRegion(ctx.keyOf(entry));
          if (ctx.homeMapNeedsTowns) {
            ctx.homeMapNeedsTowns = false;
            ctx.buildMap();
          }
        };
        li.append(button);
        entries.append(li);
      }
    };
  }
  let discovered = false;
  ctx.presentProductPage = () => {
    homeStatus.hidden = true;
    showMapReadoutKey();
    mainLink.href = exploreURL("map", {l:"town", r:null, inspect:null, camera:null, detail:null});
    $("#home-detail-explore").href = exploreURL("map",{inspect:"1",detail:"1"});
    if ($("#legend").parentElement !== $(".home-map-label")) $(".home-map-label").append($("#legend"));
    const key = ctx.state.key;
    document.body.classList.toggle("home-has-detail", !!key);
    if (renderedDetail !== key) {
      showTowns(ctx.records[key]);
      renderedDetail = key;
    }
    ctx.presentHomeObservation?.();
    if (discovered) return;
    discovered = true;
    const closest = ctx.homeHighlights?.closest ||
      Object.entries(ctx.records).filter(([, row]) => ctx.valid(row) && row.town !== "000")
        .sort(([, a], [, b]) => ctx.marginOf(a) - ctx.marginOf(b)).slice(0, 10);
    if (closest.length) $("#home-closest").textContent = ctx.areaName(closest[0][1], true) +
      " · 兩人相差 " + ctx.marginOf(closest[0][1]).toFixed(2) + " 個百分點";
    for (const [region, row] of closest) {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = exploreURL("map", { r: region, l: "town", inspect: "1", detail:"1", m:"margin",camera:null });
      link.textContent = ctx.areaName(row, true) + " · " + ctx.marginOf(row).toFixed(2) + " 個百分點";
      li.append(link);
      $("#home-close-races ol").append(li);
    }
    const [nationalWinner] = ctx.national().candidates;
    const otherCount = Object.values(ctx.records).filter((row) =>
      ctx.valid(row) && row.county !== "00000" && row.town === "000" && row.candidates[0].name !== nationalWinner.name).length;
    $("#home-geographic-result").textContent = otherCount + " 個縣市由其他候選人領先。";
    $('[data-home-discover="closest"]').href = exploreURL("map", { r: closest[0]?.[0], inspect: "1", detail:"1", l: "town", m:"margin", camera:null, sort: "margin" });
    $('[data-home-discover="votes"]').href = exploreURL("chart", { chart: "bubble" });
    $("#home-map-votes").href = $('[data-home-discover="votes"]').href;
    import("./home-findings.js").then(({ presentHomeFindings }) => presentHomeFindings(ctx, exploreURL));
  };
}
