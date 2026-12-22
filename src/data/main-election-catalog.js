import { merge } from "topojson-client";
import { registerElectionCapabilities, catalogId, isCatalogId } from "../core/capabilities.js";
import { countyOf, gap, loadElectionContests, placeName, validTotal } from "./election-workbench.js";

const shortParty = party => ({中國國民黨:"國民黨",民主進步黨:"民進黨",台灣民眾黨:"民眾黨",臺灣民眾黨:"民眾黨"})[party] ||
  (/無黨籍|未經政黨推薦|^無$|^連署$/.test(party) ? "無黨籍" : party || "未列政黨");

function resultRow(contest, county, town) {
  const total = validTotal(contest), denominator = contest.voteShareBasis === "cast" ? contest.cast : total;
  const difference = gap(contest);
  return {
    county, town, name:contest.name, catalogContest:contest, total,
    cast:contest.cast ?? null, eligible:contest.eligible ?? null, invalid:contest.invalid ?? null, valid:total,
    turnout:contest.eligible && contest.cast != null ? contest.cast * 100 / contest.eligible : null,
    margin:difference == null || !total ? NaN : 100 * difference / total,
    candidates:contest.candidates.map(c => ({
      ...c, number:c.ballot, party:contest.citizens ? c.name : shortParty(c.party ?? (contest.allocation ? c.name : "")),
      share:denominator && c.votes != null ? c.votes * 100 / denominator : NaN,
    })),
  };
}

export function installMainElectionCatalog(ctx) {
  const cache = new Map();
  const assembly = /^(?:總統副總統|立委（政黨票）|臺灣省長|國大代表（政黨票）)$/;
  ctx.ensureCatalogElection = async id => {
    if (!isCatalogId(id) || ctx.data[id]) return;
    const index = await ctx.electionIndex();
    const entry = index.find(item => catalogId(item.id) === id);
    if (!entry) throw Error("找不到這場選舉");
    const contests = await loadElectionContests(ctx.loadJSON, entry);
    const before = entry.date.length > 4 ? entry.date < "2010-11-27" : Number(entry.date) < 2010;
    const baseCounties = ctx.standardGeography.counties;
    const oldNames = {"臺北縣":"H0001","臺中縣":"H0002","臺南縣":"H0003","高雄縣":"H0004","桃園縣":"68000"};
    const currentCodes = new Map(baseCounties.map(f => [placeName(f.properties.COUNTYNAME), f.properties.COUNTYCODE]));
    const countyCode = name => name ? (before ? oldNames[name] : name === "桃園縣" ? "68000" : null) || currentCodes.get(name) : null;
    let counties = baseCounties;
    if (before) {
      const topology = await ctx.loadJSON("history-counties-pre2010.topo.json");
      counties = Object.entries(Object.groupBy(topology.objects.layer1.geometries, f=>placeName(f.properties.COUNTYNAME)))
        .map(([name, units]) => ({
          type:"Feature", properties:{COUNTYNAME:name, COUNTYCODE:countyCode(name)}, geometry:merge(topology,units),
        }));
    } else if (entry.date < "2014-11-29") counties = counties.map(f => f.properties.COUNTYCODE === "68000"
      ? {...f, properties:{...f.properties, COUNTYNAME:"桃園縣"}} : f);
    const labels = Object.fromEntries(counties.map(f=>[f.properties.COUNTYCODE,f.properties.COUNTYNAME]));
    const whole = !!entry.parts || assembly.test(entry.name) || !!entry.ballot ||
      /^(?:縣市長|直轄市長)$/.test(entry.name) || /^(?:補選|重行選舉)$/.test(entry.kind) && /(?:縣長|市長)/.test(entry.name) && contests.length === 1;
    const regionCount = new Map();
    for (const r of contests) if (r.county) regionCount.set(r.county,(regionCount.get(r.county)||0)+1);
    const actual = new Map(), records = {};
    const counters = new Map();
    const nationwide = contests.find(r=>!r.county || r.id==="total");
    const shared = !!(whole && (assembly.test(entry.name) || entry.ballot || nationwide?.citizens) &&
      validTotal(nationwide || {}) && nationwide.candidates.length > 1 && (entry.kind !== "罷免" || contests.length > 1));
    for (const contest of contests) {
      let county = countyCode(contest.county || countyOf(contest.name));
      if (!county && entry.workbench.areas.length === 1) county = countyCode(entry.workbench.areas[0]);
      county ??= "HAREA";
      const serial = (counters.get(county) || 0) + 1;
      counters.set(county, serial);
      const aggregate = shared && contest === nationwide;
      const countyTotal = whole && regionCount.get(contest.county) === 1 && county !== "HAREA" &&
        (entry.kind !== "罷免" || contest.id !== "total");
      const town = aggregate || countyTotal ? "000" : String(serial).padStart(3,"0");
      const row = resultRow(contest, aggregate ? "00000" : county, town);
      const key = row.county + "/" + row.town;
      actual.set(contest.id, key);
      records[key] = row;
      if (county === "HAREA") labels[county] = "選舉範圍";
    }
    labels.HAREA ||= "選舉範圍";
    const geo = contests.length>1 && (Object.values(records).some(r=>r.county !== "00000" && r.county !== "HAREA") || entry.workbench.areas.length > 0);
    const known = Object.values(records).filter(r=>r.county!=="00000" && r.total > 0);
    const districts = entry.name === "立法委員（區域）" && ["2020-01-11","2024-01-13"].includes(entry.date)
      ? await ctx.loadJSON(entry.date.startsWith("2020") ? "workbench-districts-2020.json" : "districts-2024.json") : null;
    const districtByCode = new Map(contests.filter(c=>c.district).map(c=>[countyCode(c.county)+":"+c.district,actual.get(c.id)]));
    const townsByName = new Map(ctx.standardGeography.towns.map(f=>[
      f.properties.COUNTYCODE + ":" + placeName(f.properties.TOWNNAME), f,
    ]));
    // Source township contests are identifiable by their complete original
    // county/town names. Use their modern shapes as locators only.
    const isTownshipOffice = /^(?:鄉鎮市長|直轄市山地原住民區長)(?:[（(]|$)/.test(entry.name);
    const features = districts?.features.flatMap(f=>{
      const key = districtByCode.get(f.properties.COUNTYCODE+":"+f.properties.district);
      return key ? [{...f,properties:{...f.properties,TOWNCODE:key.replace("/",""),TOWNNAME:records[key].name}}] : [];
    }) || [];
    const provinceCouncil = entry.name.startsWith("臺灣省議員");
    if (provinceCouncil) {
      const shapes = new Map(counties.map(f=>[f.properties.COUNTYCODE,f]));
      for (const contest of contests) {
        if (!contest.county || contest.name !== contest.county + "選舉區") continue;
        const key = actual.get(contest.id), shape = shapes.get(records[key].county);
        if (shape) features.push({...shape,properties:{...shape.properties,TOWNCODE:key.replace("/",""),TOWNNAME:contest.name}});
      }
    }
    if (!before && isTownshipOffice && !districts) {
      for (const contest of contests) {
        if (!contest.township) continue;
        const key = actual.get(contest.id), row = records[key];
        const feature = townsByName.get(row.county + ":" + placeName(contest.township));
        if (feature) features.push({...feature, properties:{...feature.properties,TOWNCODE:key.replace("/","")}});
      }
    }
    const hasCountyRows = known.some(r=>r.town === "000");
    const hasDistrictRows = known.some(r=>r.town !== "000");
    const mapped = features.length>0 || hasCountyRows;
    const views = [...(mapped ? ["map"] : []), ...(known.length > 1 ? ["hex","bubble"] : []), ...(known.length >= 5 ? ["scatter"] : [])];
    if (shared && hasCountyRows && records["00000/000"].candidates.length === 3 && !entry.ballot) views.push("ternary");
    if (shared && hasCountyRows && records["00000/000"].candidates.length >= 2 &&
      records["00000/000"].candidates.length <= 5) views.push("small");
    if (!views.length) views.push("results");
    const type = hasCountyRows || !hasDistrictRows ? "county" : "town";
    const metrics = ["winner","validVotes","enp","concentration",
      ...(known.some(r=>r.candidates.length > 1) ? ["runner"] : []),
      ...(known.some(r=>Number.isFinite(r.margin)) ? ["margin","leadVotes","competitive"] : []),
      ...(known.some(r=>r.turnout != null) ? ["turnout"] : []),
      ...(shared ? ["share","difference","advantage"] : []),
    ];
    const note = entry.name==="臺灣省長" ? "當屆省轄 21 縣市，直轄市及金門、連江未參選。" : !contests.length ? "本場已有目錄與出處，得票明細待補。" : !geo ? "本場以票數或席次呈現，沒有可對應的地理投票單位。"
      : districts && features.length ? "依當屆投票村里歸屬合併選區，圖形經簡化。"
      : provinceCouncil && features.length ? "採改制前縣市界繪製同名選區；跨區原住民選區列於圖表與結果。"
      : features.length ? "以現行鄉鎮界按縣市與鄉鎮名定位；僅同名對應處著色。"
      : hasDistrictRows && !hasCountyRows ? "縣市地圖用於定位。請在等格圖、氣泡圖、分布圖或地區排名查看各選區。"
      : before ? "採改制前 25 縣市底圖，保留當屆開票單位。" : "依當屆開票縣市著色。";
    registerElectionCapabilities(id,{geography:[...(hasCountyRows || !hasDistrictRows ? ["county"] : []), ...(hasDistrictRows ? ["town"] : [])],views,metrics,shared,conditions:shared,dual:shared && geo,note});
    ctx.CFG[id] = {year:Number(entry.date.slice(0,4)),title:entry.workbench.title,date:entry.date,level:type,catalog:true};
    ctx.data[id] = records;
    cache.set(id,{entry,contests,actual,counties,labels,features,geo,before,type,known,hasDistrictRows,isTownshipOffice,districts:!!districts});
  };
  ctx.catalogElection = (id = ctx.state.e) => cache.get(id);
  ctx.applyElectionGeography = id => {
    const custom = cache.get(id);
    if (custom === ctx.catalogGeography) return;
    ctx.catalogGeography = custom;
    const base = ctx.standardGeography;
    ctx.counties = custom?.counties || base.counties;
    ctx.towns = custom?.features || base.towns;
    ctx.data.counties = custom?.labels || base.labels;
    ctx.lodFeatures[0] = new Map([...ctx.counties,...ctx.towns].map(f=>[ctx.geoKey(f),f]));
    ctx.$("#county-filter").replaceChildren(new Option("全臺縣市",""),
      ...Object.entries(ctx.data.counties).filter(([code])=>code!=="HAREA").map(([code,name])=>new Option(name,code)));
    ctx.geoByKey = {};
    ctx.world = undefined;
  };
}
