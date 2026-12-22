export const electionCapabilities = {
  president: {
    geography: ["county", "town"],
    views: ["map", "hex", "bubble", "ternary", "small", "scatter"],
    conditions: true,
    dual: true,
  },
  legislator: {
    geography: ["district"],
    views: ["map", "hex", "bubble", "small", "scatter"],
    metrics: ["winner", "runner", "margin", "turnout"],
    conditions: false,
    dual: false,
  },
};
export const catalogId = id => "catalog-" + id;
export const isCatalogId = id => typeof id === "string" && id.startsWith("catalog-");
const indexedElections = new Map();
export function registerElectionCapabilities(id, options) {
  indexedElections.set(id, options);
}

const geography = ["county", "town"];
const common = ["map", "hex", "bubble", "scatter"];
const localMetrics = ["winner","runner","margin","turnout","validVotes","leadVotes","competitive","enp","concentration"];
export function capabilitiesFor(id) {
  if (indexedElections.has(id)) return indexedElections.get(id);
  if (Object.hasOwn(electionCapabilities,id)) return electionCapabilities[id];
  if (/^president_/.test(id)) {
    // Keep the original triangle only for a shared, complete three-way ballot.
    const three = ["president_2012","president_2016","president_2020"].includes(id);
    return {geography, views: [...common,...(three ? ["ternary"] : []), ...(!["president_1996","president_2000"].includes(id) ? ["small"] : [])], conditions:true,dual:true};
  }
  if (/^mayor_/.test(id)) return {geography,views:common,metrics:localMetrics,conditions:false,dual:false};
  if (/^partylist_/.test(id)) return {geography,views:common,conditions:false,dual:false};
  return electionCapabilities.president;
}
export const chartDefault = id => indexedElections.has(id) ? capabilitiesFor(id).views[0]
  : capabilitiesFor(id).views.includes("ternary") ? "ternary" : "hex";
export const commonBallot = id => indexedElections.get(id)?.shared ?? (id !== "legislator" && !id.startsWith("mayor_"));
export function metricAllowed(id,metric) {
  const {metrics}=capabilitiesFor(id);
  if(id==="partylist_2008" && ["turnout","bivariate"].includes(metric)) return false;
  if(metric==="swing" && id!=="president") return false;
  return !metrics || metrics.includes(metric);
}
export function ballotNames(records,id) {
  return commonBallot(id) ? records?.["00000/000"]?.candidates?.map(c=>c.name) || [] : [];
}

export function capabilityNote(election) {
  if (indexedElections.has(election)) return indexedElections.get(election).note;
  if (/_\d{4}$/.test(election)) {
    return "歷屆結果以現行縣市／鄉鎮市區邊界作示意定位；各屆行政區改制與村里調整存在，跨屆鄉鎮差值不據此直接推算。僅供同屆內比較。";
  }
  return election === "legislator"
    ? "區域立委以 73 個選區計票。全臺候選人得票率地圖與三方圖適用於各地使用同一組候選人的選舉。"
    : "縣市與鄉鎮結果各自以有效票為分母。跨屆下級邊界須先核驗，未核驗的地區不計差值。";
}
