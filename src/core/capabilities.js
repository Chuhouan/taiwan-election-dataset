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

// County-level historical elections: county geography only, comparable within a year only.
// President-style history reuses the president views minus ternary; others drop conditions/dual.
const HIST_VIEWS = ["map", "hex", "bubble", "small", "scatter"];
const HISTORY_PRES = { geography: ["county"], views: HIST_VIEWS, conditions: true, dual: true };
const HISTORY_LOCAL = { geography: ["county"], views: HIST_VIEWS, conditions: false, dual: false };

export function capabilitiesFor(election) {
  if (electionCapabilities[election]) return electionCapabilities[election];
  if (/^president_\d{4}$/.test(election)) return HISTORY_PRES;
  if (/^(mayor|partylist)_\d{4}$/.test(election)) return HISTORY_LOCAL;
  return electionCapabilities.president;
}

export function capabilityNote(election) {
  if (/_\d{4}$/.test(election)) {
    return "歷屆縣市層級結果，以統一 22 縣市統計範圍呈現；跨屆候選人與政黨組成不同，僅供同屆內比較，不直接以顏色或差值推算選民轉移。";
  }
  return election === "legislator"
    ? "區域立委以 73 個選區計票。全臺候選人得票率地圖與三方圖適用於各地使用同一組候選人的選舉。"
    : "縣市與鄉鎮結果各自以有效票為分母。跨屆下級邊界須先核驗，未核驗的地區不計差值。";
}
