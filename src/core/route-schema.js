import { cameraFromRoute } from "./router.js";
import { capabilitiesFor, ballotNames, metricAllowed, isCatalogId, chartDefault } from "./capabilities.js";

export const routeEnums = {
  e: ["president", "legislator"], chart: ["map", "hex", "bubble", "ternary", "small", "scatter"],
  l: ["county", "town"], sort: ["margin", "name", "votes", "turnout", "metric"],
  "pair-order": ["votes", "gap", "lead"],
  distribution: ["swarm", "scatter", "histogram", "ecdf", "box", "dumbbell"],
  export: ["range", "selected", "all"], drawer: ["table", "compare"],
  split: Array.from({length:21}, (_,i) => String(40+i)), focus: ["map", "chart", "both"],
  "f-logic": ["and", "or"], "f-mode": ["replace", "intersection", "union", "highlight"],
  "point-color": ["party", "county"], "point-size": ["fixed", "votes"],
  "density-mode": ["points", "contour", "hexbin"], "density-weight": ["regions", "votes"],
  "bubble-layout": ["county", "geo", "rank", "pack", "bar"], "bubble-panel": ["rank", "chart"], "bubble-group": ["party"],
  "bubble-canvas": ["fit", "tall"],
  "hex-layout": ["geo", "party", "margin", "votes"], "hex-labels": ["simple", "standard", "detail"],
  "axis-x": ["turnout", "margin", "share", "votes"], "axis-y": ["turnout", "margin", "share", "votes"],
  "axis-color": ["party", "county"], "axis-size": ["fixed", "votes"],
  "plot-xScale": ["linear", "log"], "plot-yScale": ["linear", "log"],
  "map-encoding": ["area", "margin", "symbols", "dots", "peaks"], "color-mode": ["standard", "accessible"],
  "label-density": ["sparse", "standard", "rich"], "boundary-style": ["county", "town", "subtle"],
  "island-insets": ["compact", "expanded", "true-position"], seats: ["full", "regional"], "seat-focus": ["all", "區域", "不分區", "原住民"],
  view: ["plot","compare"], "seat-order": ["party","kind"],
  "parliament-view": ["chamber", "flow"],
  "f2-logic": ["and", "or"], "f-inter": ["and", "or"],
};
const binary = ["plot-focus", "dual", "detail", "list", "labels", "groups", "relative", "difference", "small-reverse", "inspect", "ternary-focus", "density", "focus-mode"];
const booleans = ["ternary-references", "ternary-extremes", ...["quadrants", "trend", "labels", "brush", "neutral"].map((k) => "plot-" + k)];

export function validateRoute(input, { records, counties, extraMetrics = [] } = {}) {
  const p = new URLSearchParams(input), corrected = new Set();
  const remove = (key) => { p.delete(key); corrected.add(key); };
  const enums = {
    ...routeEnums,
    e: [...new Set([...routeEnums.e, ...Object.keys(records || {}).filter(id=>isCatalogId(id) || /^(?:president|mayor|partylist)_\d{4}$/.test(id))])],
    m: ["winner", "runner", "margin", "turnout", "share", ...extraMetrics],
  };
  if (!p.has("m") && p.has("v") && enums.m.includes(p.get("v"))) { p.set("m", p.get("v")); p.delete("v"); }
  for (const [key, allowed] of Object.entries(enums)) if (p.has(key) && !allowed.includes(p.get(key))) remove(key);
  for (const key of binary) if (p.has(key) && !["0", "1"].includes(p.get(key))) remove(key);
  for (const key of booleans) if (p.has(key) && !["true", "false"].includes(p.get(key))) remove(key);
  const id = p.get("e") || "president";
  const candidates = records?.[id]?.["00000/000"]?.candidates ? ballotNames(records[id],id) : ["賴清德","侯友宜","柯文哲"];
  for (const key of ["candidate", "candidate-b", "other", "f-candidate", "reference-candidate"])
    if (p.has(key) && !candidates.includes(p.get(key))) remove(key);
  for (const key of ["f-share", "f-turnout", "f-margin", "reference-share", "f2-share", "f2-turnout", "f2-margin"])
    if (p.has(key) && (p.get(key).trim() === "" || !Number.isFinite(+p.get(key)) || +p.get(key) < 0 || +p.get(key) > 100)) remove(key);
  for (const [key, max] of [["camera", 28], ["ternary-camera", 6], ["small-camera", 12], ["history-camera", 12], ["village-camera", 28]])
    if (p.has(key) && !cameraFromRoute(p.get(key), max)) remove(key);
  const election = p.get("e") || "president", rs = records?.[election];
  for (const key of ["c", "context-county"]) if (p.has(key) && counties && !counties[p.get(key)]) remove(key);
  if (p.has("r") && rs && !rs[p.get("r")]?.total) remove("r");
  for (const key of ["selection", "pins", "group-a", "group-b", "f-base"]) {
    if (!p.has(key) || !rs) continue;
    const original = p.get(key), clean = [...new Set(original.split(","))]
      .filter((k) => rs[k]?.total > 0 && counties?.[rs[k].county]).slice(0, key === "pins" ? 3 : 368).join(",");
    if (clean !== original) { if (clean) p.set(key, clean); else p.delete(key); corrected.add(key); }
  }
  const {views,dual,conditions} = capabilitiesFor(election);
  if (p.has("chart") && !views.includes(p.get("chart"))) { p.set("chart",chartDefault(election)); corrected.add("chart"); }
  if (p.has("m") && !metricAllowed(election,p.get("m"))) { p.set("m","winner"); corrected.add("m"); }
  if (!dual && p.has("dual")) remove("dual");
  if (!conditions) for(const k of [...p.keys()]) if (/^(f2?-|group-|groups$)/.test(k)) remove(k);
  for (const key of ["group-name-a", "group-name-b"])
    if (p.has(key)) p.set(key, p.get(key).trim().slice(0, 24));
  return { params: p, corrected: [...corrected] };
}
