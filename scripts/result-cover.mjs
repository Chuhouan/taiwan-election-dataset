import { geoMercator, geoPath } from "d3";
import { feature } from "topojson-client";
import { partyIcon } from "../src/ui/party-emblems.js";
import { electedMark } from "../src/ui/elected-mark.js";
import { candidatePortrait } from "../src/ui/candidate-portraits.js";

const affiliations = {
  民主進步黨: ["民進黨", "#16804f", "jade"],
  中國國民黨: ["國民黨", "#2758b5", "ink"],
  台灣民眾黨: ["民眾黨", "#267b84", "slate"],
  親民黨: ["親民黨", "#cf7c30", "slate"],
  新黨: ["新黨", "#ba960e", "slate"],
  無黨籍及未經政黨推薦: ["無黨籍", "#81613d", "slate"],
  連署: ["連署", "#81613d", "slate"],
};
const portraits = { 李登輝:"lee", 陳水扁:"chen", 馬英九:"ma", 蔡英文:"tsai", 賴清德:"lai" };
const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
const affiliation = party => affiliations[party] || [party, "#9983b4", "slate"];

const individual = c => ["連署","無黨籍及未經政黨推薦","無黨籍"].includes(c.party);
function series(c, election) {
  if (!individual(c)) return affiliation(c.party);
  return [c.name, ["#81613d","#95668a","#65737b","#75679c"][election.candidates.filter(individual).findIndex(x=>x.name===c.name)%4] || "#81613d"];
}
function results(election) {
  const fmt = new Intl.NumberFormat("zh-TW");
  const rows = election.candidates.map(c => {
    const [short] = affiliation(c.party), [,color] = series(c, election);
    const pct = 100*c.votes/election.validVotes;
    return `<li style="--vote-color:${color};--vote-share:${pct}%">
      ${candidatePortrait(c.name, "president_"+election.year)}
      <div class="cover-candidate"><strong>${partyIcon(short==="連署"?"無黨籍":short)}${escape(c.name)}${c.elected ? electedMark : ""}</strong><small>${escape(c.party==="連署"?"連署參選":c.party==="無黨籍及未經政黨推薦"?short:c.party)}</small></div>
      <div class="cover-votes"><b>${pct.toFixed(2)}<em>%</em></b><small>${fmt.format(c.votes)}</small></div>
    </li>`;
  });
  return `<h2>全臺結果 <small>有效票 ${fmt.format(election.validVotes)}</small></h2>
    <div class="cover-result-units" aria-hidden="true"><span>得票率</span><span>票數（票）</span></div>
    <ol aria-label="${election.year} 全國候選人結果">${rows.join("")}</ol>`;
}

export function coverRound(election, countyElection) {
  const winner = election.candidates.find(c => c.elected);
  if (!winner || !election.validVotes || countyElection.year !== election.year)
    throw Error("封面缺少可核驗的全國結果");
  const leaders = {}, legend = [], counts = new Map();
  for (const [id, row] of Object.entries(countyElection.units)) {
    if (!row.validVotes || row.available === false || !row.candidates?.length) continue;
    const c = row.candidates.reduce((best,item)=>item.votes>best.votes ? item : best);
    counts.set(c.name, (counts.get(c.name) || 0) + 1);
    leaders[id] = [series(c,election)[1], row.name + " · " + c.name + " " + (100*c.votes/row.validVotes).toFixed(2) + "%"];
  }
  for (const candidate of election.candidates) {
    const [short, color] = series(candidate,election);
    legend.push(`<span><i style="background:${color}"></i>${partyIcon(individual(candidate)?"無黨籍":short)}${escape(short)} <b>${counts.get(candidate.name) || 0}</b></span>`);
  }
  if (Object.keys(leaders).length < 22) legend.push('<span>斜線　缺資料</span>');
  return {
    year:election.year, term:9 + (election.year-1996)/4, name:winner.name,
    tone:affiliation(winner.party)[2], photo:portraits[winner.name] || "",
    rate:(100*winner.votes/election.validVotes).toFixed(2), leaders, legend:legend.join(""),
    results:results(election),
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
  const [tx,ty]=path.projection()([119.53125,25.799891182088317]);
  const [tr,tb]=path.projection()([122.34375,21.289374355860417]);
  return `<svg class="cover-map" viewBox="0 0 500 620" aria-label="各縣市領先組別" role="group">
    <defs><pattern id="cover-na" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="currentColor"/></pattern></defs>
    ${mainland.map(f=>link(f,`<path id="cover-county-${id(f)}" d="${path(f)}"/>`)).join("")}${insets}
    <clipPath id="cover-coast">${mainland.map(f=>`<use href="#cover-county-${id(f)}"/>`).join("")}</clipPath>
    <image class="cover-terrain" aria-hidden="true" href="./terrain.webp" x="${tx}" y="${ty}" width="${tr-tx}" height="${tb-ty}" preserveAspectRatio="none" clip-path="url(#cover-coast)"/>
    <text x="388" y="572" class="cover-scale">離島獨立比例</text>
  </svg>`;
}

export function resultCover(history, counties, topology, mainland = false) {
  const rounds = history.elections.map(e => coverRound(e, counties.elections.find(r=>r.year===e.year)));
  const d = rounds.find(row=>row.year===2024);
  return `<section hidden id="result-cover" data-tone="${d.tone}" data-photo="${d.photo}" aria-labelledby="cover-election">
    <div class="cover-building" aria-hidden="true"></div>
    <div class="cover-person" aria-hidden="true"></div>
    <div class="cover-type">
      <h1 id="cover-election"><span>${d.year}</span>${mainland ? "年台灣地區領導人選舉" : "第 " + d.term + " 任總統選舉"}</h1>
      <div class="cover-name">${electedMark}<strong>${escape(d.name)}</strong></div>
      <div class="cover-rate"><small>全國得票率</small><span>${d.rate}</span><em>%</em></div>
      <a class="cover-enter" href="${d.href}">進入分析 <svg width="33" height="16" viewBox="0 0 33 16" fill="none" aria-hidden="true"><path d="M0 8h31M24 1l7 7-7 7" stroke="currentColor" stroke-width="1.5"/></svg></a>
    </div>
    <div class="cover-geography">
      ${countyPlate(topology,d)}
      <div class="cover-legend"><strong>各縣市領先組別</strong><div>${d.legend}</div></div>
    </div>
    <div class="cover-right">
      <section id="cover-index" aria-label="選舉索引"><a href="./about/">選舉索引 ↗</a></section>
      <section class="cover-results" aria-live="polite">${d.results}</section>
    </div>
    <script type="application/json" id="cover-rounds">${JSON.stringify(rounds).replaceAll("<","\\u003c")}</script>
  </section>
  <details class="cover-credit" hidden><summary>資料及影像來源</summary>
    <div>
    <p>中央選舉委員會 · 全國及各縣市得票率分別以全國及當地有效票為分母。依現行 22 縣市統計範圍彙整各屆第一名，離島獨立比例。山影為地形，非得票差距。<a href="./terrain.txt">Mapzen · USGS</a> · <a href="./about/">資料與方法</a> · <a href="./fonts-LICENSE.txt">Noto Serif TC 字體授權</a></p>
    <p><a href="https://commons.wikimedia.org/wiki/File:Lee_Teng-hui_official_portrait.png">李登輝官方肖像</a> · 李登輝基金會 · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>。封面肖像經縮放、遮罩及調色。眼神跟隨滑鼠為網頁互動效果，原照為靜態照片。</p>
    <p>總統府 · 政府網站資料開放宣告（各原圖附授權）<br>
    <a href="https://commons.wikimedia.org/wiki/File:陳水扁總統.jpg">陳水扁</a>、<a href="https://commons.wikimedia.org/wiki/File:蔡英文官方元首肖像照.png">蔡英文</a>、<a href="https://commons.wikimedia.org/wiki/File:賴清德總統.jpg">賴清德（駐日代表處）</a>、<a href="https://commons.wikimedia.org/wiki/File:Ma_Ying-jeou_MOFA_Presidential_Portrait_2008.png">馬英九（外交部）</a>。</p>
    <p><a href="https://commons.wikimedia.org/wiki/File:Presidential_office_building_(Taipei,_Taiwan_2017)_(38638559425).jpg">Presidential office building (Taipei, Taiwan 2017)</a> · Paul Arps · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>，裁切、灰階及網點處理。</p>
    </div>
  </details>`;
}
