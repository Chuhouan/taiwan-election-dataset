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

// Historical elections: county + township geography. Records are exported at both
// levels; township polygons are the modern boundary used as a schematic location for
// each era's town, so cross-era township comparison is not asserted.
// President-style history reuses the president views minus ternary; local races drop
// conditions/dual.
const HIST_VIEWS = ["map", "hex", "bubble", "small", "scatter"];
const HISTORY_PRES = { geography: ["county", "town"], views: HIST_VIEWS, conditions: true, dual: true };
const HISTORY_LOCAL = { geography: ["county", "town"], views: HIST_VIEWS, conditions: false, dual: false };

export function capabilitiesFor(election) {
  if (electionCapabilities[election]) return electionCapabilities[election];
  if (/^president_\d{4}$/.test(election)) return HISTORY_PRES;
  if (/^(mayor|partylist)_\d{4}$/.test(election)) return HISTORY_LOCAL;
  return electionCapabilities.president;
}

export function capabilityNote(election) {
  if (/_\d{4}$/.test(election)) {
    return "歷屆結果以現行縣市／鄉鎮市區邊界作示意定位；各屆行政區改制與村里調整存在，跨屆鄉鎮差值不據此直接推算。僅供同屆內比較。";
  }
  return election === "legislator"
    ? "區域立委以 73 個選區計票。全臺候選人得票率地圖與三方圖適用於各地使用同一組候選人的選舉。"
    : "縣市與鄉鎮結果各自以有效票為分母。跨屆下級邊界須先核驗，未核驗的地區不計差值。";
}
