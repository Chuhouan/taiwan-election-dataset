import "../styles/atlas-land.css";

// Interior anchors in the projected 600-unit mainland frame. Tiny cities
// keep distinct county/city suffixes when the dense style is requested.
const anchors = {
  10017:[283,28,"基隆"],63000:[249,43,"北市"],65000:[266,73,"新北"],
  68000:[196,65,"桃園"],10018:[153,92,"竹市"],10004:[196,111,"竹縣"],
  10005:[149,147,"苗栗"],66000:[141,196,"臺中"],10007:[76,234,"彰化"],
  10008:[157,260,"南投"],10009:[66,281,"雲林"],10020:[72,323,"嘉市"],
  10010:[110,337,"嘉縣"],67000:[49,383,"臺南"],64000:[87,413,"高雄"],
  10013:[106,486,"屏東"],10014:[163,436,"臺東"],10015:[224,269,"花蓮"],
  10002:[264,125,"宜蘭"]
};

export function installCartography(ctx) {
  const { atlasDesktop } = ctx;
  // The language layer owns the translated text. Rewrite only when the
  // underlying short or full name actually changes.
  const labelSources = new WeakMap();
  ctx.placeCountyNames = (labels,boxes) => {
    const {transform:t,state:s} = ctx;
    if (!atlasDesktop.matches || !labels[0]?.classList.contains("county-label")) return;
    const placed = new Set(labels);
    const [x0,y0,ratio] = ctx.islandFrame;
    const scale = ratio*t.k, dense = s.cartography.labels==="rich" && scale<1.55;
    const sparse = s.cartography.labels==="sparse";
    const nodes = labels.map(n=>{
      const code = n.__data__.properties.COUNTYCODE, key=ctx.geoKey(n.__data__);
      const [u,v,short] = anchors[code] || [0,0,n.__data__.properties.COUNTYNAME];
      const active = key===s.key || key===ctx.hoveredLabelKey;
      const minor = ["10017","10018","10020"].includes(code);
      const major = code.endsWith("000");
      const label = (dense || scale<.79 || (minor && scale<2) || (code==="63000" && scale<1.45)) ? short : n.__data__.properties.COUNTYNAME;
      const size = minor && scale < 1.42 ? 10 : Math.max(11,Math.min(18,Math.round(scale*3+ (minor?9:major?11.5:10.5))));
      const [x,y] = t.apply(anchors[code] ? [x0+u*ratio,y0+v*ratio] : [+n.dataset.x,+n.dataset.y]);
      return {n,code,label,size,x,y,minor,major,active};
    }).sort((a,b)=>b.active-a.active||b.major-a.major||b.minor-a.minor);
    for (const {n,code,label,size,x,y,minor,major,active} of nodes) {
      if (!active && (!s.labels || (s.county && code!==s.county) ||
        (sparse && !major && !["10002","10015","10014","10013","10008"].includes(code)))) continue;
      const half=label.length*size*.535+3, box=[x-half,y-size*.65-2,x+half,y+size*.65+2];
      if (box[0]<3||box[2]>ctx.w-3||box[1]<1||box[3]>ctx.h-1||
        boxes.some(([a,b,c,d])=>box[0]<c&&box[2]>a&&box[1]<d&&box[3]>b)) continue;
      if (labelSources.get(n) !== label) {
        if (n.textContent !== label) n.textContent = label;
        labelSources.set(n, label);
      }
      n.style.fontSize=size+"px";
      n.setAttribute("transform","translate("+t.invertX(x)+","+t.invertY(y+size*.34)+") scale("+1/t.k+")");
      n.classList.toggle("selected-label",active);
      n.classList.toggle("on-land",!!anchors[code]&&(!minor||scale>=1.6)&&!ctx.filterActive&&!s.brushed.length&&
        ["winner","runner"].includes(s.metric)&&ctx.mapEncoding==="area"&&(!s.county||s.county===code));
      n.removeAttribute("display");
      boxes.push(box);
    }
    return placed;
  };
}
