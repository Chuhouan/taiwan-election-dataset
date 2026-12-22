import { geoMercator, geoPath } from "../vendor-d3.js";
import { feature, merge } from "topojson-client";
import { countyOf, placeName, validTotal } from "../data/election-workbench.js";

const historySource = "https://github.com/g0v/twgeojson/blob/85212c5cff73b706730e624024120b134c15f861/json/twCounty2010.topo.json";
const islandNames = ["連江縣", "金門縣", "澎湖縣"];
const rose = "#a15b3a";
const teal = "#267c79";
const palette = new Map([
  ["中國國民黨", "#315ca8"], ["國民黨", "#315ca8"], ["民主進步黨", "#24805d"],
  ["民進黨", "#24805d"], ["台灣民眾黨", "#218895"], ["臺灣民眾黨", "#218895"],
  ["親民黨", "#b17136"], ["新黨", "#ad8621"], ["時代力量", "#a77d24"],
]);
export const partyTone = party => palette.get(party) || "#697a83";
const countyRaces = /^(?:總統副總統|直轄市長|縣市長|臺灣省長|臺灣省議員(?:（區域）)?|國大代表（政黨票）|立委（政黨票）)$/;

export async function electionMap(loadJSON, election, contests) {
  if (election.kind === "間接選舉" || election.allocation) return null;
  const historical = election.date < "2010-11-27";
  const region = election.workbench.areas;
  if (!region.length && !contests.some(c => c.county)) return null;
  const districtMap = election.name === "立法委員（區域）" && ["2020-01-11", "2024-01-13"].includes(election.date);
  const historicalDistricts = districtMap && election.date === "2020-01-11";
  const oldName = election.date < "2014-11-29";
  const topology = await loadJSON(historical ? "history-counties-pre2010.topo.json" : "home-counties.json");
  const areas = historical ? Object.entries(Object.groupBy(topology.objects.layer1.geometries, g => placeName(g.properties.COUNTYNAME)))
    .map(([name, geometries]) => ({ type: "Feature", geometry: merge(topology, geometries), properties: { name } }))
    : feature(topology, topology.objects.counties).features.map(f => ({
      ...f, properties: { ...f.properties, name: oldName && f.properties.COUNTYNAME === "桃園市" ? "桃園縣" : f.properties.COUNTYNAME },
    }));
  const known = new Set(areas.map(f => f.properties.name));
  const byCounty = new Map();
  for (const contest of contests) {
    const county = contest.county || countyOf(contest.name);
    if (!known.has(county)) continue;
    if (!byCounty.has(county)) byCounty.set(county, []);
    byCounty.get(county).push(contest);
  }
  for (const name of region) if (known.has(name) && !byCounty.has(name)) byCounty.set(name, []);
  if (!byCounty.size) return null;
  const byDistrict = districtMap ? new Map(contests.map(c => [c.county + ":" + c.district, c])) : null;
  const codeNames = new Map(areas.map(f => [f.properties.COUNTYCODE, f.properties.name]));
  const districtData = districtMap ? (await loadJSON(historicalDistricts ? "workbench-districts-2020.json" : "districts-2024.json")).features : [];
  const singleSeatCounties = election.kind === "改選" && election.name === "立法委員（區域）" &&
    election.date >= "2008-01-12" && !districtMap;
  return { areas, byCounty, byDistrict, districtData, codeNames, historical, historicalDistricts, singleSeatCounties,
    wholeCounty: election.kind === "改選" && countyRaces.test(election.name) || /^(公投|修憲複決)$/.test(election.kind)
      || /^(補選|重行選舉)$/.test(election.kind) && byCounty.size === 1 && contests.length === 1 && /[縣市]長/.test(election.name),
  };
}

export function drawElectionMap(host, map, { selected, district, setCounty, esc, format }) {
  const fc = features => ({ type:"FeatureCollection", features });
  const mainland = map.areas.filter(f => !islandNames.includes(f.properties.name));
  const path = geoPath(geoMercator().fitExtent([[137, 25], [540, 530]], fc(mainland)));
  const byName = new Map(map.areas.map(f => [f.properties.name, f]));
  const project = Object.fromEntries(islandNames.filter(n => byName.has(n)).map((name, i) => [
    name, geoPath(geoMercator().fitExtent([[16, i*136+45], [110, i*136+133]], byName.get(name))),
  ]));
  const mark = (f, name, paths, contest, county, active, countyResults = []) => {
    const candidate = contest?.candidates[0];
    const fill = contest?.citizens && contest.agree != null ? (contest.agree >= 0.5 ? teal : rose)
      : validTotal(contest || {}) && candidate?.votes !== contest.candidates[1]?.votes ? partyTone(candidate.party) : null;
    const scope = contest ? contest.name : name;
    const description = candidate && candidate.votes != null ? " · " + candidate.name + " " + format(candidate.votes) + " 票"
      : countyResults.length ? " · " + countyResults.length + " 個結果單位" : " · 選舉地區";
    return `<path d="${paths(f)}" class="ew-map-shape${active ? " is-current" : ""}" ${active ? `data-ew-county="${esc(county)}" data-ew-district="${esc(contest?.id || "")}" role="button" tabindex="0" aria-label="${esc(scope + description)}"` : ""}${fill ? ` style="--area-color:${fill}"` : ""}><title>${esc(scope + (active ? description : ""))}</title></path>`;
  };
  const counties = map.areas.map(f => {
    const name = f.properties.name;
    const contests = map.byCounty.get(name) || [];
    const result = map.wholeCounty ? contests.find(c => c.name === name || c.name === name + "選舉區")
      : map.singleSeatCounties && contests.length === 1 ? contests[0] : null;
    return mark(f, name, project[name] || path, result, name, !map.byDistrict && map.byCounty.has(name), contests);
  });
  const districts = map.districtData.map(f => {
    const county = map.codeNames.get(f.properties.COUNTYCODE);
    const c = map.byDistrict.get(county + ":" + f.properties.district);
    return mark(f, county, project[county] || path, c, county, !!c);
  });
  host.innerHTML = `<svg class="ew-map" viewBox="0 0 550 550" role="group" aria-label="${map.byDistrict ? "區域立委選區" : "縣市分布"}">${counties.join("")}${districts.join("")}${islandNames.map((name,i) => `<text x="16" y="${i*136+37}" data-place-name>${name}</text>`).join("")}</svg>
    <p class="ew-map-note">${map.historicalDistricts ?
      '按 2020 年開票表村里歸屬合併 2019 年歷史村里界，鳳山及三民採 2020 年版。 <a href="https://data.gov.tw/dataset/130549" target="_blank" rel="noopener">村里界圖資 ↗</a>'
      : map.byDistrict ? "依 2024 年村里歸屬繪製的選區範圍。"
      : map.wholeCounty ? "填色為各縣市得票第一名，公投則標示同意或不同意票較多的一方。"
      : map.singleSeatCounties ? "單席縣市按得票第一名填色。多席縣市用中性色定位，點選後可查各選區。"
      : "著色縣市可定位到該地選舉；縣市輪廓與選區範圍可能不同。"}
      離島另行縮放。${map.historical ? ` <a href="${historySource}" target="_blank" rel="noopener">改制前 25 縣市圖資 ↗</a>`
      : !map.byDistrict ? ' <a href="https://data.gov.tw/dataset/7442" target="_blank" rel="noopener">縣市界來源 ↗</a>' : ""}</p>`;
  for (const shape of host.querySelectorAll("[data-ew-county]")) {
    const inspected = district
      ? shape.dataset.ewDistrict === district
      : shape.dataset.ewCounty === selected;
    shape.classList.toggle("is-selected", inspected);
    shape.setAttribute("aria-pressed", String(inspected));
    const activate = () => setCounty(shape.dataset.ewCounty, shape.dataset.ewDistrict);
    shape.onclick = activate;
    shape.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    };
  }
}
