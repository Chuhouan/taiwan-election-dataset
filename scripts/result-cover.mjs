import { geoMercator, geoPath } from "d3";
import { feature } from "topojson-client";
import { partyIcon } from "../src/ui/party-emblems.js";

const affiliations = {
  民主進步黨: ["民進黨", "#16804f", "jade"],
  中國國民黨: ["國民黨", "#2758b5", "ink"],
  台灣民眾黨: ["民眾黨", "#267b84", "slate"],
  親民黨: ["親民黨", "#cf7c30", "slate"],
  無黨籍及未經政黨推薦: ["無黨籍", "#81613d", "slate"],
  連署: ["連署", "#81613d", "slate"],
};
const portraits = { 賴清德: "lai", 馬英九: "ma" };
const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
const affiliation = party => affiliations[party] || [party, "#9983b4", "slate"];

export function coverRound(election, countyElection) {
  const winner = election.candidates.find(c => c.elected);
  if (!winner || !election.validVotes || countyElection.year !== election.year)
    throw Error("封面缺少可核驗的全國結果");
  const leaders = {}, legend = [], counts = new Map();
  for (const [id, row] of Object.entries(countyElection.units)) {
    if (!row.validVotes || row.available === false || !row.candidates?.length) continue;
    const c = row.candidates.reduce((best,item)=>item.votes>best.votes ? item : best);
    counts.set(c.party, (counts.get(c.party) || 0) + 1);
    leaders[id] = [affiliation(c.party)[1], row.name + " · " + c.name + " " + (100*c.votes/row.validVotes).toFixed(2) + "%"];
  }
  for (const party of new Set(election.candidates.map(c => c.party))) {
    const [short, color] = affiliation(party);
    legend.push(`<span><i style="background:${color}"></i>${partyIcon(short)}${escape(short)} <b>${counts.get(party) || 0}</b></span>`);
  }
  if (Object.keys(leaders).length < 22) legend.push('<span>斜線　缺資料</span>');
  return {
    year:election.year, term:9 + (election.year-1996)/4, name:winner.name,
    tone:affiliation(winner.party)[2], photo:portraits[winner.name] || "",
    rate:(100*winner.votes/election.validVotes).toFixed(2), leaders, legend:legend.join(""),
    valid:election.validVotes, candidates:election.candidates.map(({name,party,votes})=>({name,party,votes})),
    href:"./explore/?l=county" + (election.year === 2024 ? "" : "&e=president_"+election.year),
  };
}

// Same administrative geometry as the live map. Fit the outlying islands independently.
function countyPlate(topology, round) {
  const counties = feature(topology,topology.objects.counties).features;
  const towns = feature(topology,topology.objects.towns).features;
  const id = f => f.properties.COUNTYCODE;
  const islands = ["09007","09020","10016"];
  const mainland = counties.filter(f => !islands.includes(id(f)));
  const fit = (geometry,extent) => geoPath(geoMercator().fitExtent(extent,geometry)).digits(1);
  const path = fit({ type:"FeatureCollection", features:mainland },[[58,30],[430,594]]);
  function link(f,content) {
    const code = id(f), [color, label] = round.leaders[code] || ["url(#cover-na)",f.properties.COUNTYNAME+" · 缺資料"];
    return `<a data-place="${code}" aria-label="${escape(label)}" fill="${color}" href="${round.href}&amp;r=${code}%2F000"><title>${escape(label)}</title>${content}</a>`;
  }
  const insets = islands.map((code,i) => {
    const f = counties.find(g=>id(g)===code), x=388, y=276+i*96;
    const draw = (g,left,right,top=26,bottom=79) => `<path class="cover-isles" d="${fit(g,[[left,y+top],[right,y+bottom]])(g)}"/>`;
    const part = remote => ({type:"MultiPolygon",coordinates:f.geometry.coordinates.filter(poly=>(poly[0][0][0]>119)===remote)});
    const group = towns.filter(t=>id(t)===code);
    const remote = ["望安鄉","七美鄉"];
    let shapes;
    if (code==="09007") shapes=group.map((t,j)=>draw(t,x+j*23,x+j*23+19)).join("");
    if (code==="09020") shapes=draw(part(false),x,x+63)+draw(part(true),x+68,x+85);
    if (code==="10016") shapes=draw({
      type:"FeatureCollection",features:group.filter(t=>!remote.includes(t.properties.TOWNNAME))
    },x,x+60)+remote.map((n,j)=>draw(group.find(t=>t.properties.TOWNNAME===n),x+67,x+85,28+j*25,47+j*25)).join("");
    return link(f,`<path class="cover-rule" d="M${x} ${y}h86"/><text x="${x}" y="${y+17}">${f.properties.COUNTYNAME}</text>${shapes}`);
  }).join("");
  return `<svg class="cover-map" viewBox="0 0 500 620" aria-label="各縣市第一名政黨" role="group">
    <defs><pattern id="cover-na" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="currentColor"/></pattern></defs>
    ${mainland.map(f=>link(f,`<path d="${path(f)}"/>`)).join("")}${insets}
    <text x="388" y="572" class="cover-scale">離島獨立比例</text>
  </svg>`;
}

export function resultCover(history, counties, topology) {
  const rounds = history.elections.map(e => coverRound(e, counties.elections.find(r=>r.year===e.year)));
  const d = rounds.find(row=>row.year===2024);
  return `<section hidden id="result-cover" data-tone="${d.tone}" data-photo="${d.photo}" aria-labelledby="cover-election">
    <div class="cover-building" aria-hidden="true"></div>
    <div class="cover-person" aria-hidden="true"></div>
    <div class="cover-type">
      <div id="cover-election"><span>${d.year}</span>第 ${d.term} 任總統選舉</div>
      <div class="cover-name"><small>當選人</small><strong>${escape(d.name)}</strong></div>
      <div class="cover-rate"><small>全國得票率</small><span>${d.rate}</span><em>%</em></div>
      <a class="cover-enter" href="${d.href}">進入分析 <svg width="33" height="16" viewBox="0 0 33 16" fill="none" aria-hidden="true"><path d="M0 8h31M24 1l7 7-7 7" stroke="currentColor" stroke-width="1.5"/></svg></a>
    </div>
    <div class="cover-geography">
      ${countyPlate(topology,d)}
      <div class="cover-legend"><strong>各縣市第一名政黨</strong><div>${d.legend}</div></div>
    </div>
    <script type="application/json" id="cover-rounds">${JSON.stringify(rounds).replaceAll("<","\\u003c")}</script>
  </section>
  <div class="cover-totals" hidden><table><caption></caption><thead><tr><th>候選人</th><th>政黨</th><th>得票數</th><th>得票率</th></tr></thead><tbody></tbody></table></div>
  <details class="cover-credit" hidden><summary>資料及影像來源</summary>
    <p>中央選舉委員會 · 全國及各縣市得票率分別以全國及當地有效票為分母。依現行 22 縣市統計範圍彙整各屆第一名，離島獨立比例。<a href="./about/">資料與方法</a> · <a href="./fonts-LICENSE.txt">Noto Serif TC 字體授權</a></p>
    <p>賴清德肖像 · 總統府提供，駐日代表處，<a href="https://commons.wikimedia.org/wiki/File:賴清德總統.jpg">原圖及政府網站資料開放宣告</a>。馬英九肖像 · 總統府提供，外交部，<a href="https://commons.wikimedia.org/wiki/File:Ma_Ying-jeou_MOFA_Presidential_Portrait_2008.png">原圖及政府網站資料開放宣告</a>。肖像經縮放、遮罩及調色。</p>
    <p><a href="https://commons.wikimedia.org/wiki/File:Presidential_office_building_(Taipei,_Taiwan_2017)_(38638559425).jpg">Presidential office building (Taipei, Taiwan 2017)</a> · Paul Arps · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>，裁切、灰階及網點處理。</p>
  </details>`;
}
