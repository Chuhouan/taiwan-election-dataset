// Geography stays in the hit layer. These marks move with the projection, never with the pointer.
export const mapStyles = {
  margin: "領先政黨與勝差",
  dots: "選票點密度",
  peaks: "淨領先票柱",
};
export const captions = {
  margin: "顏色為領先政黨 · 深淺為前兩名差距（百分點）",
  dots: "每點約 500 票 · 顏色為政黨 · 各鄉鎮內隨機分布，非選民位置",
  peaks: "柱高與前兩名票數差成正比 · 顏色為領先政黨",
};
export function available(ctx, style) {
  if (!mapStyles[style]) return true;
  if (ctx.isLeg() || ctx.catalogElection()?.hasDistrictRows || !ctx.atlasDesktop?.matches) return false;
  if (style === "dots") return /^president(?:_|$)/.test(ctx.state.e) && ctx.towns?.length > 0 &&
    ctx.towns.some(f => ctx.records[ctx.geoKey(f)]?.total > 0);
  const election=ctx.catalogElection();
  return !election || (election.type==="county" && /^(直轄市長及縣市長|直轄市長|縣市長|臺灣省長)$/.test(election.entry.name)
    && election.known.some(r=>Number.isFinite(r.margin)));
}
export function normalizeArt(ctx) {
  if (mapStyles[ctx.mapEncoding] && (ctx.state.metric !== "winner" || !available(ctx,ctx.mapEncoding)))
    ctx.mapEncoding="area";
}
export const bands=[.24,.48,.73,1];
export function gapBand(gap) {
  return gap < 3 ? 0 : gap < 8 ? 1 : gap < 15 ? 2 : 3;
}
export function artColor(ctx,record,key) {
  const color=ctx.fill(record,key);
  if (!mapStyles[ctx.mapEncoding] || !record?.total) return color;
  if (ctx.mapEncoding==="dots") return document.documentElement.dataset.theme==="night" ? "#192d41" : "#e3ebf0";
  const gap=ctx.marginOf(record);
  if (record.candidates?.length < 2 || !Number.isFinite(gap)) return "url(#map-missing)";
  const mix=ctx.mapEncoding==="peaks" ? .18 : bands[gapBand(gap)];
  return ctx.d3.interpolateRgb("#f2f6fc",color)(mix);
}

const geometryCache=new WeakMap();
function relief(ctx) {
  const {world,mainProjection}=ctx;
  const coast=world.select(".coastal-wash").attr("d");
  if (!coast || !mainProjection) return;
  // XYZ 9/426..429/218..224. Only the mainland uses this projection.
  const [x,y]=mainProjection.translate(), unit=2*Math.PI*mainProjection.scale()/512;
  const group=world.insert("g",".county-borders").attr("class","atlas-relief")
    .attr("pointer-events","none").attr("aria-hidden","true");
  group.append("clipPath").attr("id","terrain-mask").append("path").attr("d",coast);
  group.append("image").attr("href",new URL("./terrain.webp",document.baseURI).href)
    .attr("x",x+170*unit).attr("y",y-38*unit).attr("width",4*unit).attr("height",7*unit)
    .attr("clip-path","url(#terrain-mask)").attr("preserveAspectRatio","none");
}
export function renderArt(ctx){
  const {world,state,mapEncoding:mode}=ctx;
  ctx.mapSvg.attr("data-art",mode);
  const reliefOn=ctx.atlasDesktop?.matches && mode==="area" && ["winner","runner"].includes(state.metric) &&
    !ctx.isLeg() && !state.county && !ctx.filterActive && !state.brushed.length && !world.select(".coastal-wash").empty();
  if(!reliefOn) world.selectAll(".atlas-relief").remove();
  else if(world.select(".atlas-relief").empty()) relief(ctx);
  const needed=mode==="dots"||mode==="peaks";
  const included=needed ? new Set(ctx.scoped().map(ctx.keyOf)) : new Set();
  const signature=[mode,state.e,state.level,ctx.colorMode,document.documentElement.dataset.theme,...included].join("|");
  if(geometryCache.get(world.node())===signature) return;
  geometryCache.set(world.node(),signature);
  world.selectAll(".art-marks").remove();
  const host = ctx.$("#map-host");
  host.querySelector(".map-drawing-state")?.remove();
  ctx.mapSvg.attr("aria-busy",needed ? "true" : null);
  if(!needed) return;
  const progress = document.createElement("span");
  progress.className = "map-drawing-state";
  progress.setAttribute("role","status");
  progress.textContent = mode==="dots" ? "正在繪製選票點位…" : "正在繪製票差…";
  host.append(progress);
  ctx.peakMax=null;
  const group=world.insert("g",".county-borders").attr("class","art-marks")
    .attr("aria-hidden","true").attr("pointer-events","none");
  const features=mode==="dots"||state.level==="town" ? ctx.towns : ctx.counties;
  const rows=[];
  for(const f of features){
    const key=ctx.geoKey(f),r=ctx.records[key],path=ctx.geoByKey[key]?.path;
    if(!r?.total || !path || !included.has(state.level==="county"?r.county+"/000":key)) continue;
    rows.push({f,key,r,path});
  }
  import("./vote-marks.js").then(({density,peaks})=>{
    if(!group.node()?.isConnected || geometryCache.get(world.node())!==signature) return;
    if(mode==="dots") return density(ctx,group,rows);
    else {
      peaks(ctx,group,rows);
      const key=ctx.$(ctx.dualMode?"#dual-map-legend .map-overlay-key":"#legend .map-overlay-key");
      if (key && ctx.peakMax) key.textContent=captions.peaks+" · 最高 "+ctx.fmt(ctx.peakMax)+" 票";
    }
  }).catch(()=>{
    if(group.node()?.isConnected && ctx.mapEncoding===mode){
      ctx.mapEncoding="area";
      ctx.updateUI();
    }
  }).finally(()=>{
    if (progress.isConnected) {
      progress.remove();
      ctx.mapSvg.attr("aria-busy",null);
    }
  });
}
