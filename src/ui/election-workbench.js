import { axisBottom, bin, select, scaleLinear } from "../vendor-d3.js";
import { gap, loadElectionContests, locationAliases, validTotal } from "../data/election-workbench.js";
import { drawElectionMap, electionMap, partyTone } from "./election-workbench-map.js";
import { electedMark } from "./elected-mark.js";
import { partyIcon } from "./party-emblems.js";
import "../styles/election-workbench.css";

const fmt = new Intl.NumberFormat("zh-TW").format;
const number = value => Number.isFinite(value) ? fmt(value) : "—";
const pct = (n, d) => n != null && d > 0 ? (n * 100 / d).toFixed(2) + "%" : "—";
const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;",
})[char]);
const option = (value, label = value) => `<option value="${safe(value)}">${safe(label)}</option>`;
const linkTo = (path, params) => path + "?" + new URLSearchParams(params);
const includesCounty = (county, result) => !county || locationAliases(county).includes(result);

export async function installElectionWorkbench(ctx) {
  document.title = ctx.editionText?.("歷屆選舉｜臺灣選舉觀測") || "歷屆選舉｜臺灣選舉觀測";
  document.body.classList.remove("loading");
  const header = ctx.$(".app-header");
  const page = document.createElement("main");
  page.className = "election-workbench";
  header.after(page);
  const hidden = Array.from(document.body.children)
    .filter(node => node !== header && node !== page && node.tagName !== "SCRIPT");
  for (const node of hidden) node.classList.add("ew-underlay");
  page.innerHTML = `
    <header class="ew-head"><div><p class="ew-eyebrow">1987 — <span data-ew-year></span></p><h1>歷屆選舉</h1></div>
      <a href="./explore/?mode=history&amp;archive=all&amp;archive-year=all">歷史資料室 ↗</a></header>
    <form class="ew-filters" aria-label="篩選歷屆選舉">
      <label>類型<select name="type"><option value="">全部類型</option></select></label>
      <label>年份<select name="year"><option value="">全部年份</option></select></label>
      <label>地區<select name="county"><option value="">全部地區</option></select></label>
      <label>搜尋<input name="q" type="search" placeholder="選舉名稱、選區或日期"></label>
      <button type="reset">重設</button>
    </form>
    <div class="ew-grid">
      <section class="ew-index" aria-label="選舉清單"><output class="ew-count" aria-live="polite">正在載入選舉目錄…</output>
        <div class="ew-entries"></div></section>
      <section class="ew-result" aria-label="選舉結果" aria-busy="true" tabindex="-1"></section>
    </div>`;
  const $ = s => page.querySelector(s);
  const form = $(".ew-filters");
  const field = name => form.elements.namedItem(name);
  const entries = $(".ew-entries");
  const panel = $(".ew-result");
  const query = new URLSearchParams(location.search);
  const regionScope = row => row.county;
  const normalized = text =>
    (ctx.normalizeSearchText?.(text) || text).replace(/[臺台]/g, "台").replace(/[縣县]/g, "县").toLocaleLowerCase();
  let elections, active, rows = [], map = null, seq = 0, mapError = false;
  let displayLimit = 75;
  let visual = ["map", "gap", "spread", "table"].includes(query.get("show")) ? query.get("show") : "map";
  let currentDistrict = query.get("district") || "";

  function currentURL() {
    const params = {};
    for (const control of form.querySelectorAll("select,input")) if (control.value) params[control.name] = control.value;
    if (active) params.contest = active.id;
    if (currentDistrict) params.district = currentDistrict;
    if (visual !== "map") params.show = visual;
    return linkTo(location.pathname, params);
  }
  const sync = () => history.replaceState(null, "", currentURL());
  const visibleCounties = () => {
    const county = field("county").value;
    return active?.workbench.areas.includes(county) ? [county] : locationAliases(county);
  };

  function renderIndex() {
    const {type, year, q, county} = Object.fromEntries(new FormData(form));
    const tokens = normalized(q).trim().split(/\s+/).filter(Boolean);
    const matches = elections.filter(r => (!type || r.workbench.type === type) && r.date.startsWith(year) &&
      (!county || r.workbench.areas.some(area => includesCounty(county, area))) &&
      tokens.every(token => normalized([r.date, r.kind, r.name, r.workbench.title, r.workbench.type, ...r.workbench.areas].join(" ")).includes(token)));
    $(".ew-count").textContent = fmt(matches.length) + " 筆選舉與投票資料";
    const position = matches.findIndex(r => r.id === active?.id);
    const count = Math.max(displayLimit, position + 1);
    entries.innerHTML = matches.slice(0, count).map(r =>
      `<a data-ew-entry="${safe(r.id)}" href="${safe(linkTo(location.pathname,{...Object.fromEntries(new FormData(form)),contest:r.id}))}"${r.id === active?.id ? ' aria-current="page"' : ""}>
        <time>${safe(r.date)}</time><strong>${safe(r.workbench.title)}</strong><small>${safe(r.kind)}${r.status === "部分票數" || r.status === "待補票數" ? " · " + safe(r.status) : ""}</small></a>`).join("") +
      (matches.length > count ? '<button class="ew-more" type="button">顯示更多選舉</button>' : "");
    return matches;
  }

  function comparableMargins(contests) {
    const comparable = contests.some(c => c.county) ? contests.filter(c => c.county) : contests;
    return comparable.map(c => ({...c, gap:gap(c)})).filter(c => c.gap != null && !c.allocation);
  }

  function renderGapChart(host, contests) {
    const values = comparableMargins(contests).sort((a,b) => a.gap - b.gap);
    if (!values.length) {
      host.innerHTML = '<p class="ew-empty">目前範圍沒有可計算前兩名票差的結果。</p>';
      return;
    }
    const shown = values.slice(0, 12);
    const x = scaleLinear().domain([0, Math.max(1, ...shown.map(c => c.gap))]).range([0, 220]).nice();
    host.innerHTML = `<h3>前兩名票差最小的選區</h3><svg class="ew-gap-axis" viewBox="0 0 240 28" aria-label="票差刻度，單位為票"></svg>
      <ol class="ew-gap-rows">${shown.map(c => `<li><button type="button" data-ew-detail="${safe(c.id)}">
        <span>${safe(c.name)}</span><i style="--bar:${x(c.gap) / 2.2}%"></i><b>${fmt(c.gap)} 票</b></button></li>`).join("")}</ol>
      <p class="ew-map-note">共 ${fmt(values.length)} 個可計算單位，顯示最接近的 ${shown.length} 個。多席次選區的前兩名差距與最後一席的當選門檻是不同指標。</p>`;
    select(host.querySelector("svg")).append("g").attr("transform", "translate(10,2)").call(axisBottom(x).ticks(4).tickSizeOuter(0));
  }

  function renderDistribution(host, contests) {
    const values = comparableMargins(contests).filter(c => validTotal(c));
    if (!values.length) {
      host.innerHTML = '<p class="ew-empty">目前範圍沒有可計算勝差比例的結果。</p>';
      return;
    }
    const bins = bin().domain([0,100]).thresholds([5,10,15,20,30,50,75]).value(c=>100*c.gap/c.valid)(values);
    const max = Math.max(...bins.map(b => b.length));
    host.innerHTML = `<h3>前兩名勝差分布</h3><div class="ew-histogram" role="list" aria-label="前兩名勝差分布">
      ${bins.map(b => `<div role="listitem"><span>${b.x0}–${b.x1} 個百分點</span><i style="--bar:${100*b.length/max}%"></i><b>${b.length}</b></div>`).join("")}
      </div><p class="ew-map-note">每列為該區間的結果單位數。勝差以各自有效票為分母；區間含起點，最後一列也包含 100。</p>`;
  }

  function renderDetail(host, contest) {
    if (!contest) {
      host.innerHTML = '<p class="ew-empty">這個範圍沒有候選人或投票明細。</p>';
      return;
    }
    const total = validTotal(contest);
    const denominator = contest.voteShareBasis === "cast" ? contest.cast : total;
    const max = contest.candidates[0]?.votes || 1;
    const kpis = [
      [contest.allocation ? "候選人票數合計" : "有效票", number(total)],
      ["投票率", pct(contest.cast, contest.eligible)],
      ["前兩名票差", number(contest.allocation ? null : gap(contest))],
    ].filter(([name, value]) => value !== "—" && (!contest.allocation || name === "候選人票數合計"));
    host.innerHTML = `<header><h3>${safe(contest.name)}</h3>${contest.partial ? '<small>票數或分母未齊</small>' : ""}</header>
      ${kpis.length ? `<dl class="ew-kpis">${kpis.map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>` : ""}
      <div class="ew-table"><table><thead><tr><th scope="col">${contest.citizens ? "選項" : contest.allocation ? "政黨" : "候選人／名單"}</th><th scope="col">票數</th>
      ${denominator && !contest.allocation ? `<th scope="col">${contest.voteShareBasis === "cast" ? "占投票數" : "有效票占比"}</th>` : ""}
      ${contest.allocation ? '<th scope="col">不分區</th><th scope="col">僑選</th>' : contest.candidates.some(c=>c.seats != null) ? '<th scope="col">席次</th>' : ""}
      </tr></thead><tbody>
      ${contest.candidates.map(c => `<tr><th scope="row"><span>${partyIcon(c.party)}${safe(c.name)}${c.elected && c.seats == null ? electedMark : ""}</span>
        ${c.party && c.party !== c.name ? `<small>${safe(c.party)}</small>` : ""}${c.tied ? '<small>同票</small>' : ""}
        ${c.votes != null ? `<i class="ew-vote-bar" style="--bar:${100*c.votes/(denominator || max)}%;--choice:${partyTone(c.party)}"></i>` : ""}</th>
        <td>${number(c.votes)}</td>${denominator && !contest.allocation ? `<td>${pct(c.votes,denominator)}</td>` : ""}
        ${contest.allocation ? `<td>${number(c.listed)}</td><td>${number(c.overseas)}</td>` : contest.candidates.some(x=>x.seats != null) ? `<td>${number(c.seats)}</td>` : ""}
      </tr>`).join("")}</tbody></table></div>
      ${contest.issues?.length ? `<p class="ew-map-note">${safe(contest.issues.join("；"))}</p>` : ""}
      ${contest.correction ? `<p class="ew-map-note">${safe(contest.correction.note)} <a href="${safe(contest.correction.source)}" rel="noopener" target="_blank">當選公告 ↗</a></p>` : ""}`;
  }

  function openCounty(county, district = "") {
    field("county").value = county;
    currentDistrict = district;
    sync();
    renderIndex();
    renderResults();
  }

  function applyFilters() {
    sync();
    const matches = renderIndex();
    if (matches.some(r => r.id === active?.id)) {
      if (panel.getAttribute("aria-busy") === "false" && !panel.querySelector(".ew-retry")) renderResults();
    } else if (matches.length) selectElection(matches[0]);
    else {
      seq++;
      active = undefined;
      rows = [];
      panel.setAttribute("aria-busy", "false");
      panel.innerHTML = '<p class="ew-empty">沒有符合條件的選舉。</p>';
      sync();
    }
  }

  function renderResults() {
    panel.setAttribute("aria-busy", "false");
    const county = field("county").value;
    const aliases = visibleCounties();
    const scoped = county ? rows.filter(r => aliases.includes(regionScope(r))) : rows;
    const contest = scoped.find(r => r.id === currentDistrict) || scoped[0];
    const dedicated = active.workbench.election;
    const margins = comparableMargins(rows);
    const controls = [map ? ["map", "地圖"] : null,
      margins.length ? ["gap", "勝差排名"] : null,
      margins.filter(c=>validTotal(c)).length > 1 ? ["spread", "分布"] : null,
      ["table", "得票表"]].filter(Boolean);
    const show = controls.some(([code])=>code === visual) ? visual : controls[0][0];
    const sources = `<a href="${safe(active.source)}" target="_blank" rel="noopener">原始來源 ↗</a>${(active.references || []).map(([url, title]) => `<a href="${safe(url)}" target="_blank" rel="noopener">${safe(title)} ↗</a>`).join("")}`;
    panel.innerHTML = `<div class="ew-result-head"><p>${safe(active.date)} · ${safe(active.kind)} · ${safe(active.status)}${active.before_martial_law_end ? " · 解嚴前史" : ""}</p>
      <h2>${safe(active.workbench.title)}</h2>
      ${active.total ? `<strong class="ew-status">${active.passed ? "通過" : "未通過"}</strong>` : ""}
      ${active.summary ? `<p>${safe(active.summary)}</p>` : ""}
      <div class="ew-result-actions">
        ${dedicated ? `<a href="${safe(linkTo("./explore/", {e:dedicated, chart:"map", l:"county"}))}">完整地圖與圖表 ↗</a>` : ""}
        ${active.ballot ? `<a href="${safe(linkTo("./explore/", {referendum:"1",ballot:active.ballot}))}">公投分區詳情 ↗</a>` : ""}
        ${active.local ? `<a href="${safe(linkTo("./explore/",{mode:"history", archive:contest?.archive || active.local[0], "archive-year":active.date.slice(0,4)}))}">原始資料表 ↗</a>` : ""}
        <button type="button" class="ew-copy">複製結果連結</button>
      </div></div>
      ${rows.length ? `<div class="ew-results-tools"><div class="ew-views" aria-label="結果圖表">${controls.map(([code,label]) => `<button type="button" data-ew-view="${code}" aria-pressed="${show === code}">${label}</button>`).join("")}</div>
      ${scoped.length > 1 ? `<label>結果單位 <select class="ew-district">${scoped.map(c=>option(c.id,c.name)).join("")}</select></label>` : ""}</div>
      <div class="ew-display${show === "table" ? " is-table" : ""}"><div class="ew-graphic"></div><section class="ew-detail"></section></div>` : `<p class="ew-empty">這筆已收錄投票事件，候選人逐人票數仍待查。</p>${map ? '<div class="ew-graphic"></div>' : ""}`}
      ${mapError ? '<p class="ew-map-note">邊界資料未能載入，可重新選取本場選舉。</p>' : ""}
      ${active.note ? `<p class="ew-map-note">${safe(active.note)}</p>` : ""}
      <footer>${sources}</footer>`;
    if (!rows.length) {
      if (map) drawElectionMap(panel.querySelector(".ew-graphic"), map, {selected:county, setCounty:openCounty, esc:safe, format:fmt});
      return;
    }
    const districtSelect = panel.querySelector(".ew-district");
    if (districtSelect) districtSelect.value = contest?.id || "";
    renderDetail(panel.querySelector(".ew-detail"), contest);
    const graphic = panel.querySelector(".ew-graphic");
    if (show === "gap") renderGapChart(graphic, scoped);
    if (show === "spread") renderDistribution(graphic, scoped);
    if (show === "map") drawElectionMap(graphic, map, {
      selected:county, district:currentDistrict, setCounty:openCounty, esc:safe, format:fmt,
    });
  }

  async function selectElection(election, detail, mobileFocus = false) {
    const id = ++seq;
    const changed = active?.id !== election.id;
    active = election;
    currentDistrict = detail || "";
    sync();
    renderIndex();
    if (!changed && panel.getAttribute("aria-busy") === "false" && !mapError && !panel.querySelector(".ew-retry")) {
      renderResults();
    } else {
      panel.setAttribute("aria-busy", "true");
      panel.innerHTML = `<h2>${safe(election.workbench.title)}</h2><p role="status">載入選舉結果…</p>`;
      try {
        const result = await loadElectionContests(ctx.loadJSON, election);
        if (id !== seq) return;
        let nextMap, failed = false;
        try { nextMap = await electionMap(ctx.loadJSON, election, result); }
        catch { failed = true; }
        if (id !== seq) return;
        rows = result;
        map = nextMap;
        mapError = failed;
        renderResults();
      } catch {
        if (id !== seq) return;
        panel.setAttribute("aria-busy", "false");
        panel.innerHTML = '<p role="alert">載入結果失敗。</p><button type="button" class="ew-retry">重試</button>';
      }
    }
    if (mobileFocus && matchMedia("(max-width: 800px)").matches) panel.focus();
  }

  try {
    elections = await ctx.loadJSON("election-index.json");
    const optionCounties = [...new Set(elections.flatMap(r=>r.workbench.areas))].sort();
    $("[data-ew-year]").textContent = elections[0].date.slice(0,4);
    field("type").insertAdjacentHTML("beforeend", [...new Set(elections.map(r=>r.workbench.type))].map(x=>option(x)).join(""));
    field("year").insertAdjacentHTML("beforeend", [...new Set(elections.map(r=>r.date.slice(0,4)))].map(x=>option(x)).join(""));
    field("county").insertAdjacentHTML("beforeend", optionCounties.map(x=>option(x)).join(""));
    for (const key of ["type","year","county","q"]) if (query.has(key)) field(key).value = query.get(key);
    const matches = renderIndex();
    const initial = elections.find(r=>r.id === query.get("contest") || r.local?.includes(query.get("source"))) || matches[0];
    if (initial) await selectElection(initial, currentDistrict);
    else {
      panel.setAttribute("aria-busy", "false");
      panel.innerHTML = '<p class="ew-empty">選取一場選舉查看結果。</p>';
    }
  } catch {
    $(".ew-count").textContent = "讀取目錄失敗";
    panel.innerHTML = '<p role="alert">無法載入選舉目錄。</p><a href="">重新載入</a>';
    panel.setAttribute("aria-busy", "false");
    return;
  }
  form.onsubmit = e => e.preventDefault();
  form.oninput = event => {
    displayLimit = 75;
    if (event.target.name === "county") currentDistrict = "";
    applyFilters();
  };
  form.onreset = () => queueMicrotask(() => {
    displayLimit = 75;
    currentDistrict = "";
    applyFilters();
  });
  entries.onclick = event => {
    const entry = event.target.closest("[data-ew-entry]");
    if (entry && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      selectElection(elections.find(r=>r.id === entry.dataset.ewEntry), "", true);
    } else if (event.target.closest(".ew-more")) {
      displayLimit += 75;
      renderIndex();
    }
  };
  panel.onchange = event => {
    if (!event.target.matches(".ew-district")) return;
    currentDistrict = event.target.value;
    sync();
    renderDetail(panel.querySelector(".ew-detail"), rows.find(c=>c.id === currentDistrict));
    for (const shape of panel.querySelectorAll("[data-ew-district]")) {
      const selected = shape.dataset.ewDistrict === currentDistrict;
      shape.classList.toggle("is-selected", selected);
      shape.setAttribute("aria-pressed", String(selected));
    }
  };
  panel.onclick = async event => {
    const view = event.target.closest("[data-ew-view]");
    const detail = event.target.closest("[data-ew-detail]");
    const retry = event.target.closest(".ew-retry");
    const copy = event.target.closest(".ew-copy");
    if (view) {
      visual = view.dataset.ewView;
      sync();
      renderResults();
      panel.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    } else if (detail) {
      currentDistrict = detail.dataset.ewDetail;
      sync();
      const select = panel.querySelector(".ew-district");
      if (select) select.value = currentDistrict;
      renderDetail(panel.querySelector(".ew-detail"), rows.find(c=>c.id === currentDistrict));
    } else if (retry) selectElection(active, currentDistrict);
    else if (copy) {
      try { await navigator.clipboard.writeText(location.href); copy.textContent = "連結已複製"; }
      catch { copy.textContent = "請複製網址列連結"; }
    }
  };
}
