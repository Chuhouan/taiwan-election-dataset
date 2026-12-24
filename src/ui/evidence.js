import { geographyEvidence } from "../data/geography-evidence.js";
import { inArchiveScope } from "../data/election-workbench.js";
const elections = [
  ["president", "president", "總統副總統"],
  ["partylist", "legislator-list", "立委政黨票"],
  ["legislator", "legislator", "區域立法委員"],
  ["mayor", "mayor", "縣市長"],
];
export function evidenceKey(id) {
  const [type, year = "2024"] = id.split("_");
  const group = elections.find(([key]) => type === key);
  return group ? group[1] + ":" + year : "";
}

export function evidenceSearchKey(item, normalize) {
  const terms = [item.dataset_id, item.election_id, item.asset];
  for (const [, prefix, title] of elections) {
    if (item.election_id.includes(prefix + ":")) terms.push(title);
  }
  const text = terms.join(" ").toLowerCase();
  return text + " " + normalize(text);
}
const units = {
  original_electoral_unit: "當屆選區",
  harmonized_whole_county: "跨屆可比縣市",
  village_and_special_statistical_units: "村里與特殊統計組",
  county_town_and_regional_district: "縣市、鄉鎮市區與區域選區",
  seat: "席次",
  derived_regional_district: "依村里合併的區域選區",
};
function datasetLabel(item, ctx) {
  const entry = registry.archives.get(item.dataset_id);
  if (entry) return [entry.year, entry.office, entry.scopeLabel?.replace("個原始縣市", " 個縣市")].filter(Boolean).join(" · ");
  const title = item.election_id.split(" + ").map(id => {
    const [type, year] = id.split(":");
    const election = elections.find(([, prefix]) => type === prefix);
    return election ? year + " " + election[2] : id.replace(":", " ");
  }).join("、");
  const [, county, district] = item.dataset_id.match(/:village:(\d+)(?:-(\d+))?$/) || [];
  return [title,units[item.geography_level],ctx.data?.counties?.[county] || county, district && "第 " + Number(district) + " 選區"].filter(Boolean).join(" · ");
}
let registry;
export async function openEvidence(ctx) {
  if (!document.querySelector("#evidence-dialog")) {
    document.body.insertAdjacentHTML("beforeend", '<dialog id="evidence-dialog" class="saved-views-dialog"><header class="filter-title"><h2>資料來源與核對</h2><button id="evidence-close" aria-label="關閉來源">×</button></header><p>跨屆比較須以相同的統計範圍為準。</p><label>搜尋資料集<input id="evidence-search" placeholder="選舉、年份、縣市碼或檔名"></label><select id="evidence-dataset" aria-label="資料集"></select><section id="evidence-detail"></section></dialog>');
    ctx.$("#evidence-close").onclick = () => ctx.$("#evidence-dialog").close();
  }
  const dialog = ctx.$("#evidence-dialog");
  if (!dialog.open) dialog.showModal();
  ctx.$("#evidence-detail").textContent = "載入來源紀錄…";
  try {
    if (!registry) {
      const [datasets, catalog] = await Promise.all([
        ctx.loadJSON("dataset-registry.json"), ctx.loadJSON("archive-catalog.json")
      ]);
      const archives = new Map(catalog.entries.map(entry => ["archive:" + entry.id, entry]));
      registry = {archives, datasets: datasets.datasets.filter(item =>
        inArchiveScope(archives.get(item.dataset_id)?.office || ""))};
    }
  }
  catch { ctx.$("#evidence-detail").textContent = "來源紀錄載入失敗，請重試。"; return; }
  const render = () => {
    const item = registry.datasets.find((d) => d.dataset_id === ctx.$("#evidence-dataset").value), host = ctx.$("#evidence-detail");
    host.replaceChildren(); if (!item) { host.textContent = "沒有符合的資料集。"; return; }
    let target = host;
    const row = (label, value, original = false) => {
      const heading = document.createElement("h3"), text = document.createElement("p");
      if (original) text.setAttribute("translate", "no");
      heading.textContent = label; text.textContent = value == null ? "未留存" : typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
      text.className = "evidence-value"; target.append(heading, text);
    };
    const status = item.verification_status;
    const verified = typeof status === "object" && status?.contests != null
      ? status.arithmetic_verified + " / " + status.contests + " 個選區票數核對一致，" + status.issues + " 項待核對"
      : ({raw_votes_and_denominators_reconciled:"票數與分母已核對",
        "7738_units_reconciled; special_units_list_only":"已核對 7,738 個統計單位，特殊統計組僅列於表中"})[status] ?? status;
    row("核對狀態", verified);
    row("跨屆比較", item.comparability?.reason?.replace("保持NA", "保留空值").replace("crosswalk","行政區對照表"));
    if (item.boundary?.method) row("統計範圍", item.boundary.method);
    target = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "原始檔案、邊界版本與校驗碼";
    target.append(summary);
    host.append(target);
    row("選舉與資料集（原始 ID）", item.election_id + " · " + item.dataset_id, true);
    row("資料檔案", item.asset, true); row("檔案 SHA-256", item.asset_sha256, true);
    row("可比性分級", item.comparability?.grade);
    row("邊界版本與衍生方法", item.boundary || "本資料集不提供可核驗幾何對應");
    if (item.boundary) row("顯示定位圖資標記", geographyEvidence(item.geography_level.includes("district") ? "district" : item.geography_level.includes("village") ? "village" : "administrative", ctx.siteMetadata));
    row("來源檔案與雜湊（原始紀錄）", item.source, true);
  };
  const normalize = ctx.normalizeSearchText ?? (text => text);
  const keys = registry.datasets.map(item => evidenceSearchKey(item, normalize) + " " + normalize(datasetLabel(item, ctx)));
  const options = registry.datasets.map(item => new Option(datasetLabel(item, ctx), item.dataset_id));
  const filter = () => {
    const query = ctx.$("#evidence-search").value.trim().toLowerCase(), normalized = normalize(query);
    const select = ctx.$("#evidence-dataset"); select.replaceChildren();
    select.append(...options.filter((_, i) => keys[i].includes(query) || keys[i].includes(normalized)));
    render();
  };
  // Open on the active ballot without putting an internal dataset id in the search field.
  ctx.$("#evidence-search").value = "";
  ctx.$("#evidence-search").oninput = filter;
  ctx.$("#evidence-dataset").onchange = render;
  filter();
  const code = evidenceKey(ctx.state.e);
  const sources = ctx.catalogElection?.()?.entry.local || [];
  const preferred = registry.datasets.find(item => sources.includes(item.dataset_id.replace(/^archive:/,"")))
    || registry.datasets.find(item => code && item.dataset_id === code + ":county")
    || registry.datasets.find(item => code && item.election_id.split(" + ").includes(code));
  if (preferred) {
    ctx.$("#evidence-dataset").value = preferred.dataset_id;
    render();
  }
}
