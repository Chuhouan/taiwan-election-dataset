import "../styles/atlas-land.css";

// Exact XYZ 9/426–429/218–224 image edges, projected into the SVG scene.
const nw = [119.53125, 25.799891182088334], se = [122.34375, 21.289374355860424];
// Interior anchors in the projected 600-unit mainland frame. Tiny cities
// keep distinct county/city suffixes when the dense style is requested.
const anchors = {
  10017:[281,32,"基隆"],63000:[249,37,"北市"],65000:[266,73,"新北"],
  68000:[196,65,"桃園"],10018:[153,92,"竹市"],10004:[196,111,"竹縣"],
  10005:[149,147,"苗栗"],66000:[141,196,"臺中"],10007:[76,234,"彰化"],
  10008:[157,260,"南投"],10009:[66,281,"雲林"],10020:[73,323,"嘉市"],
  10010:[108,328,"嘉縣"],67000:[49,383,"臺南"],64000:[87,413,"高雄"],
  10013:[106,486,"屏東"],10014:[163,436,"臺東"],10015:[224,269,"花蓮"],
  10002:[264,125,"宜蘭"]
};

export function installCartography(ctx) {
  const { $, atlasDesktop } = ctx;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "terrain-toggle";
  button.title = "本島地形陰影 · 明暗只表示地形";
  button.setAttribute("aria-label","本島地形陰影");
  button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.55" aria-hidden="true"><path d="m2 19 8-15 4 8 3-5 5 12H2ZM7 10l2 1 2-2 2 1M14 12l-2 4"/></svg>';
  $(".map-controls").prepend(button);
  let terrain = true, failed = false;
  try {terrain = localStorage.getItem("atlas-relief")!=="off"} catch {}
  button.setAttribute("aria-pressed",String(terrain));
  button.onclick = () => {
    terrain = !terrain;
    try { localStorage.setItem("atlas-relief",terrain?"on":"off"); } catch {}
    ctx.syncRelief();
    ctx.presentDesktopExperience();
  };
  ctx.mountRelief = pr => {
    if(!atlasDesktop.matches)return;
    const [x,y]=pr(nw), [r,b]=pr(se);
    const coast = ctx.world.select(".coastal-wash").attr("d");
    ctx.world.append("clipPath").attr("id","terrain-mask").append("path").attr("d",coast);
    ctx.world.insert("image",".county-borders").attr("class","atlas-relief")
      .attr("aria-hidden",true).attr("pointer-events","none").attr("clip-path","url(#terrain-mask)")
      .attr("x",x).attr("y",y).attr("width",r-x).attr("height",b-y)
      .attr("preserveAspectRatio","none")
      .on("error",()=>{failed=true;ctx.syncRelief()});
  };
  ctx.syncRelief = () => {
    const eligible = atlasDesktop.matches && !ctx.dualMode && !ctx.isLeg() && !failed &&
      ["winner","runner"].includes(ctx.state.metric) && ctx.mapEncoding==="area" &&
      !ctx.filterActive && !ctx.state.brushed.length && !ctx.state.county;
    button.hidden=!eligible;
    button.setAttribute("aria-pressed",String(terrain));
    ctx.reliefShown=!!(terrain && eligible);
    $("#metric-formula").classList.toggle("has-hillshade",ctx.reliefShown);
    const relief = ctx.world.select(".atlas-relief");
    relief.attr("display",ctx.reliefShown?null:"none");
    $("#map-host").classList.toggle("has-relief",ctx.reliefShown);
    if(ctx.reliefShown && !relief.empty() && !relief.attr("href"))relief.attr("href","terrain.webp");
  };

  ctx.placeCountyNames = (labels,boxes) => {
    const {world,transform:t,state:s} = ctx;
    if (!atlasDesktop.matches || !labels[0]?.classList.contains("county-label")) return;
    const placed = new Set(labels);
    const [x0,y0,ratio] = ctx.islandFrame;
    const scale = ratio*t.k, dense = s.cartography.labels==="rich" && scale<1.55;
    const sparse = s.cartography.labels==="sparse";
    const nodes = labels.map(n=>{
      const code = n.__data__.properties.COUNTYCODE, key=ctx.geoKey(n.__data__);
      const [u,v,short] = anchors[code];
      const active = key===s.key || key===ctx.hoveredLabelKey;
      const minor = ["10017","10018","10020"].includes(code);
      const major = code.endsWith("000");
      const label = (dense || scale<.79 || (minor && scale<2) || (code==="63000" && scale<1.45)) ? short : n.__data__.properties.COUNTYNAME;
      const size = Math.max(11,Math.min(18,Math.round(scale*3+ (minor?9:major?11.5:10.5))));
      const [x,y] = t.apply([x0+u*ratio,y0+v*ratio]);
      return {n,code,label,size,x,y,minor,major,active};
    }).sort((a,b)=>b.active-a.active||a.minor-b.minor||b.major-a.major);
    for (const {n,code,label,size,x,y,minor,major,active} of nodes) {
      if (!active && (!s.labels || (s.county && code!==s.county) ||
        (sparse && !major && !["10002","10015","10014","10013","10008"].includes(code)) ||
        (minor && !dense && scale<1.42))) continue;
      const half=label.length*size*.535+3, box=[x-half,y-size*.65-2,x+half,y+size*.65+2];
      if (box[0]<3||box[2]>ctx.w-3||box[1]<1||box[3]>ctx.h-1||
        boxes.some(([a,b,c,d])=>box[0]<c&&box[2]>a&&box[1]<d&&box[3]>b)) continue;
      if(n.textContent!==label)n.textContent=label;
      n.style.fontSize=size+"px";
      n.setAttribute("transform","translate("+t.invertX(x)+","+t.invertY(y+size*.34)+") scale("+1/t.k+")");
      n.classList.toggle("selected-label",active);
      n.classList.toggle("on-land",!minor&&!ctx.filterActive&&!s.brushed.length&&
        ["winner","runner"].includes(s.metric)&&ctx.mapEncoding==="area"&&(!s.county||s.county===code));
      n.removeAttribute("display");
      boxes.push(box);
    }
    return placed;
  };
}
