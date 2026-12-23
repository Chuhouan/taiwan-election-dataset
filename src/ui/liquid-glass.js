// Optical surface only. The filter samples the backdrop; election marks and
// text stay in the normal foreground painting and hit-testing paths.
const ns = "http://www.w3.org/2000/svg";
const targets = [
  ".cover-right", ".cover-enter", ".app-header", ".app-header .election-select",
  ".app-header .search-wrap", ".map-controls", "#atlas-plate", ".bubble-reading",
  "dialog:not(.atlas-history-page)", ".distribution-choices", ".search-results", ".scoreboard",
  ".workspace-more>div", ".research-menu-items", "#metric-popover",
  ".travelling-lens", "#ternary-navigation", "#legend", ".atlas-preview",
  ".knowledge-popover", ".atlas-short-readout", ".metric-info-popover", ".map-tooltip",
  ".village-tip", ".village-legend", ".drawer", ".command-panel", ".cover-reading",
  ".map-toolbar .segmented.small", ".map-toolbar #labels-toggle",
  ".workspace-context", ".analysis-state", ".regions-sidebar", ".detail-sidebar",
  "#conditions", "#groups-panel", ".pane-head", ".chart-stage-caption",
  ".history-header", ".county-history-header", ".archive-header", ".rf-head", ".al-rail",
].join(",");
// Full-width rails must not become containing blocks for fixed menus.
const rails=".app-header,.workspace-context,.analysis-state,.pane-head,.chart-stage-caption,.history-header,.county-history-header,.archive-header,.rf-head,.al-rail,.regions-sidebar,.detail-sidebar,#conditions,#groups-panel";
const overlays="dialog,.distribution-choices,.search-results,.scoreboard,.workspace-more>div,.research-menu-items,.knowledge-popover,.atlas-short-readout,.metric-info-popover,.map-tooltip,.village-tip,.drawer,.atlas-preview,.command-panel";
const enabled = matchMedia("(min-width:1024px) and (not (prefers-reduced-transparency:reduce)) and (forced-colors:none)");
const contrast = matchMedia("(prefers-contrast:more)");
const motion = matchMedia("(pointer:fine) and (hover:hover) and (prefers-reduced-motion:no-preference)");
const svg = (tag, attrs) => {
  const el = document.createElementNS(ns, tag);
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
  return el;
};

// A rounded-rectangle signed distance gives a continuous surface normal
// around the corner. R/G encode the two sample offsets; B fades to a
// frosted centre. The displacement falls to zero at the inner join.
function opticalField(w,h,radius) {
  const canvas = document.createElement("canvas");
  const resolution = Math.min(1, 960/Math.max(w,h), 480/Math.min(w,h));
  const cols = canvas.width = Math.ceil(w*resolution);
  const rows = canvas.height = Math.ceil(h*resolution);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(cols,rows), pixels = img.data;
  const r = Math.min(w/2,h/2,radius);
  const lip = Math.min(r,Math.max(6,Math.min(w,h)*.043),12);
  for (let j=0,k=0;j<rows;j++) {
    const y=(j+.5)*h/rows-h/2, dy=Math.abs(y)-h/2+r;
    for (let i=0;i<cols;i++,k+=4) {
      const x=(i+.5)*w/cols-w/2, dx=Math.abs(x)-w/2+r;
      const nx=Math.max(dx,0), ny=Math.max(dy,0);
      const length=Math.sqrt(nx*nx+ny*ny);
      const t=Math.min(1,Math.max(0,(r-length)/lip));
      // A steep falloff folds a narrow strip of the actual scene into
      // the rim. The flat centre receives no geometric displacement.
      const offset=length ? 126*(1-t*t)*(1-t*t)/length : 0;
      pixels[k]=128-Math.sign(x)*nx*offset;
      pixels[k+1]=128-Math.sign(y)*ny*offset;
      const blend=Math.max(0,(t-.42)/.58);
      pixels[k+2]=255*blend*blend*(3-2*blend);
      pixels[k+3]=255;
    }
  }
  ctx.putImageData(img,0,0);
  return {url:canvas.toDataURL(),scale:lip*3.15};
}

// Preserve the colour at the very edge. Limit extremes of luminance only
// under the text, as a function of the actual pixels behind the pane.
function setExposure(filter,night) {
  const menu=filter.hasAttribute("data-menu");
  const [offset,gain]=night ? (menu ? [.025,.48] : [0,.67]) : (menu ? [.44,.56] : [.27,.73]);
  const nodes=filter.querySelectorAll("feFuncR,feFuncG,feFuncB");
  for (const node of nodes) {
    node.setAttribute("intercept",offset);
    node.setAttribute("slope",gain);
  }
}
function refractor(id,w,h,r,cache,blur,adjust) {
  const key=[w,h,r].join(":");
  let field=cache.get(key);
  if(!field) {
    field=opticalField(w,h,r);
    if(cache.size>=12) cache.delete(cache.keys().next().value);
    cache.set(key,field);
  }
  const filter=svg("filter",{id,x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
  // In Chromium the feImage viewport must be in user units, even where
  // the containing document has a different <base> (e.g. /explore/).
  filter.append(
    svg("feImage",{x:0,y:0,width:w,height:h,preserveAspectRatio:"none",href:field.url,result:"normal"}),
    svg("feDisplacementMap",{in:"SourceGraphic",in2:"normal",scale:field.scale,
      xChannelSelector:"R",yChannelSelector:"G",result:"rim"}),
    svg("feColorMatrix",{in:"normal",values:"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0",result:"mask"}),
    svg("feGaussianBlur",{in:"SourceGraphic",stdDeviation:blur,edgeMode:"duplicate",result:"soft"}),
    svg("feComposite",{in:adjust?"balanced":"soft",in2:"mask",operator:"in",result:"centre"}),
    svg("feComposite",{in:"centre",in2:"rim",operator:"over"})
  );
  if (adjust) {
    filter.toggleAttribute("data-menu",adjust==="menu");
    const balance=svg("feComponentTransfer",{in:"soft",result:"balanced"});
    for(const channel of ["R","G","B"]) balance.append(svg("feFunc"+channel,{type:"linear"}));
    filter.insertBefore(balance,filter.children[4]);
    setExposure(filter,document.documentElement.dataset.theme==="night");
  }
  return filter;
}

// A single, non-interactive lens travels behind the labels. Its intrinsic
// size changes only once per destination. Stretch happens in the compositor.
function installRail(rail) {
  const nav=rail.matches(".atlas-nav");
  const selector=nav ? "a" : ".view-switch,summary";
  const lens=document.createElement("i");
  lens.className="travelling-lens";
  lens.setAttribute("aria-hidden","true");
  rail.append(lens);
  let hovered, frame=0;
  function place() {
    frame=0;
    let item=hovered || rail.querySelector(nav ? "a[aria-current]" : ".view-switch.active");
    if(item?.closest(".distribution-menu")) item=rail.querySelector("summary");
    if(!item?.offsetWidth) { if(!lens.hidden) lens.hidden=true; return; }
    const rect=item.getBoundingClientRect(), track=rail.getBoundingClientRect();
    const pad=nav ? Math.min(9,parseFloat(getComputedStyle(rail).columnGap)*.46) : 0;
    const dx=rect.left-track.left-pad;
    const width=rect.width+pad*2;
    const old=parseFloat(lens.style.left);
    const start=lens.getBoundingClientRect();
    if(lens.hidden) lens.hidden=false;
    lens.style.left=dx+"px";
    lens.style.width=width+"px";
    if (motion.matches && Number.isFinite(old) && old!==dx) {
      const x=start.left-track.left-dx;
      const ratio=start.width/width;
      const from=lens.getAnimations().find(a=>a.effect?.getKeyframes().some(k=>k.transform));
      if (!start.width) return;
      from?.cancel();
      const stretch=Math.min(.28,Math.abs(x)/410);
      lens.animate([
        {transform:"translateX("+(x+(start.width-width)/2)+"px) scaleX("+ratio+")",offset:0},
        {transform:"translateX("+(x*.4)+"px) scale("+(1+stretch)+","+(1-stretch*.38)+")",offset:.36},
        {transform:"translateX(0) scale(.978,1.04)",offset:.79},
        {transform:"none"}
      ],{duration:335,easing:"cubic-bezier(.25,.5,.25,1)"});
    }
  }
  function schedule(){if(!frame) frame=requestAnimationFrame(place)}
  function point(e) {
    const next=e.type==="pointerleave" ? null : e.target.closest(selector);
    if(next===hovered || (!next && e.type!=="pointerleave")) return;
    hovered=next;
    schedule();
  }
  function reset(){hovered=null;schedule()}
  const resize=new ResizeObserver(schedule);
  resize.observe(rail);
  rail.querySelectorAll(selector).forEach(n=>resize.observe(n));
  const observer=new MutationObserver(schedule);
  observer.observe(rail,{subtree:true,attributes:true,attributeFilter:["class","aria-current","hidden"]});
  rail.addEventListener("pointerover",point);
  rail.addEventListener("pointerleave",point);
  rail.addEventListener("click",reset);
  place();
  return ()=>{
    resize.disconnect();observer.disconnect();
    rail.removeEventListener("pointerover",point);
    rail.removeEventListener("pointerleave",point);
    rail.removeEventListener("click",reset);
    cancelAnimationFrame(frame);
    lens.remove();
  };
}

// Move only the floating readout, never the map camera. The offset is
// temporary, bounded by the map viewport and reset on viewport changes.
function installGrip(plate) {
  const grip=document.createElement("button");
  grip.type="button";
  grip.className="glass-grip";
  const label=()=>grip.title=document.documentElement.lang.includes("Hans")
    ? "拖动读数面板，双击或按回车键复位" : "拖曳讀數面板，按兩下或按 Enter 復位";
  label();
  plate.prepend(grip);
  const lang=new MutationObserver(label);
  lang.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  let grab=null, tx=0,ty=0;
  function reset() {
    tx=ty=0;
    plate.style.removeProperty("translate");
    delete plate.dataset.moved;
    finish();
  }
  function finish(){
    grab=null;
    delete plate.dataset.drag;
  }
  const events=new AbortController();
  const listen=(type,handler)=>plate.addEventListener(type,handler,{signal:events.signal});
  listen("pointerdown",e=>{
    if(!e.target.closest(".glass-grip,#plate-numbers header")) return;
    if(e.button!==0 || e.pointerType!=="mouse")return;
    const rect=plate.getBoundingClientRect(),bounds=plate.parentElement.getBoundingClientRect();
    grab={x:e.clientX-tx,y:e.clientY-ty,minX:bounds.left-rect.left+tx+5,
      maxX:bounds.right-rect.right+tx-5,minY:bounds.top-rect.top+ty+5,maxY:bounds.bottom-rect.bottom+ty-5};
    grip.setPointerCapture(e.pointerId);
    plate.dataset.drag="";
    e.stopPropagation();
  });
  listen("pointermove",e=>{
    if(!grab) return;
    tx=Math.round(Math.min(grab.maxX,Math.max(grab.minX,e.clientX-grab.x)));
    ty=Math.round(Math.min(grab.maxY,Math.max(grab.minY,e.clientY-grab.y)));
    plate.style.translate=tx+"px "+ty+"px";
    plate.dataset.moved="";
    e.stopPropagation();
  });
  grip.addEventListener("lostpointercapture",finish);
  listen("dblclick",e=>{if(e.target.closest(".glass-grip,#plate-numbers header"))reset()});
  grip.addEventListener("click",e=>{if(e.detail===0) reset()});
  const resize=new ResizeObserver(()=>{
    if(!plate.hasAttribute("data-moved")) return;
    if(!plate.offsetWidth) {reset(); return}
    const pane=plate.getBoundingClientRect(), area=plate.parentElement.getBoundingClientRect();
    ty+=Math.round(Math.max(area.top+5-pane.top,Math.min(0,area.bottom-5-pane.bottom)));
    tx+=Math.round(Math.max(area.left+5-pane.left,Math.min(0,area.right-5-pane.right)));
    plate.style.translate=tx+"px "+ty+"px";
  });
  resize.observe(plate);
  window.addEventListener("resize",reset);
  return ()=>{events.abort();reset();resize.disconnect();lang.disconnect();window.removeEventListener("resize",reset);grip.remove()};
}

function mount() {
  const host=svg("svg",{width:0,height:0,"aria-hidden":"true",focusable:"false"});
  host.style.cssText="position:absolute;overflow:hidden;pointer-events:none";
  document.body.append(host);
  const active=new Map(), fields=new Map();
  const lighting=["--light-x","--light-y","--azimuth","--shade-x","--shade-y"];
  const canBend = !!window.SVGFEDisplacementMapElement && CSS.supports("backdrop-filter","url(#lens)") &&
    /(?:Chrome|Chromium)\//.test(navigator.userAgent);
  let next=0, frame=0, pointer=null, last=null;
  function release(node) {
    const entry=active.get(node);
    if (!entry) return;
    entry.filter?.remove();
    active.delete(node);
    node.removeAttribute("data-optic");
    node.removeAttribute("data-refracts");
    for (const key of ["--refraction",...lighting]) node.style.removeProperty(key);
  }

  // Only create a field on first show or a genuine size change. Hidden
  // dialogs and previous charts must not retain their GPU resources.
  const observer=new ResizeObserver(entries=>{
    for (const {target:node,borderBoxSize} of entries) {
      const box=borderBoxSize[0];
      const w=Math.round(box.inlineSize), h=Math.round(box.blockSize);
      const radius=parseFloat(getComputedStyle(node).borderTopLeftRadius);
      const strip=node.matches(rails);
      const overlay=node.matches(overlays);
      const readout=node.matches("#atlas-plate,.bubble-reading,#legend");
      const blur=overlay ? 12 : readout ? 5 : 1.6;
      if (!node.isConnected || w<16 || h<16 || (!strip && !radius) || node.matches(".atlas-history-page") ||
          (node.id==="legend" && !node.closest(".seats-overview"))) {
        release(node); continue;
      }
      let entry=active.get(node);
      if (entry && entry.w===w && entry.h===h && entry.radius===radius) continue;
      release(node);
      entry={w,h,radius};
      active.set(node,entry);
      node.dataset.optic = strip ? "bar" : "glass";
      if (!strip && canBend && w*h<1800000) {
        try {
          const id="atlas-lens-"+(++next);
          entry.filter=refractor(id,w,h,radius,fields,blur,overlay ? "menu" : readout ? "readout" : null);
          host.append(entry.filter);
          node.setAttribute("data-refracts","");
          node.style.setProperty("--refraction","url(#"+id+") saturate(116%)");
        } catch { /* The default CSS blur remains available. */ }
      }
      if (pointer) request();
    }
  });
  function watch(root) {
    if (root.matches(targets)) observer.observe(root);
    if(root.childElementCount) root.querySelectorAll(targets).forEach(n=>observer.observe(n));
  }
  // Change optical thickness under pressure without scaling text or
  // regenerating a texture. Only the pressed surface pays for these frames.
  let pulse=0, pressed=null;
  function relax(){
    cancelAnimationFrame(pulse);
    if(pressed) pressed.map.setAttribute("scale",pressed.base);
    pressed=null;
  }
  function press(event) {
    if(!motion.matches || event.button!==0 || event.pointerType!=="mouse") return;
    const node=event.target.closest(".cover-enter,.map-controls,#atlas-plate,.search-wrap,.election-select");
    const map=active.get(node)?.filter?.querySelector("feDisplacementMap");
    if(!map) return;
    relax();
    const base=Number(map.getAttribute("scale"));
    pressed={map,base};
    const start=performance.now();
    function bend(time){
      if(!motion.matches || !map.isConnected || time-start>=425) { relax(); return; }
      const t=Math.max(0,(time-start)/425);
      const wave=.52*Math.sin(t*2*Math.PI)*(1-t)**2;
      map.setAttribute("scale",(base*(1-wave)).toFixed(2));
      pulse=requestAnimationFrame(bend);
    }
    pulse=requestAnimationFrame(bend);
  }
  document.addEventListener("pointerdown",press,{capture:true,passive:true});
  const dispose=[...document.querySelectorAll(".atlas-nav,.atlas-tabs")].map(installRail);
  const plate=document.getElementById("atlas-plate");
  if(plate) dispose.push(installGrip(plate));
  const theme=new MutationObserver(()=>{
    const night=document.documentElement.dataset.theme==="night";
    for(const entry of active.values()) if(entry.filter) setExposure(entry.filter,night);
  });
  theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  watch(document.body);
  const changes=new MutationObserver(records=>{
    for(const record of records) {
      for(const node of record.addedNodes) {
        if (node instanceof HTMLElement && node.isConnected) watch(node);
      }
    }
    for (const n of active.keys()) if (!n.isConnected) release(n);
  });
  changes.observe(document.body,{childList:true,subtree:true});

  // Read all bounds before writing. No mouse listeners on the map paths
  // and no displacement textures, layout or zoom changes during a move.
  function request() { if(!frame) frame=requestAnimationFrame(draw); }
  function draw() {
    frame=0;
    const px=pointer?.x ?? innerWidth*.23, py=pointer?.y ?? innerHeight*.1;
    const k=last ? .33 : 1;
    const x=last ? last.x+(px-last.x)*k : px;
    const y=last ? last.y+(py-last.y)*k : py;
    last={x,y};
    const writes=[];
    for(const [node,entry] of active) {
      if (node.closest("details:not([open])")) continue;
      const box=node.getBoundingClientRect();
      if (!box.width || box.bottom<0 || box.top>innerHeight) continue;
      if (node.dataset.optic==="bar" && !node.matches(".app-header,.workspace-context,.analysis-state") &&
          (x<box.left-90 || x>box.right+90 || y<box.top-90 || y>box.bottom+90)) continue;
      const u=(x-box.left)/box.width, v=(y-box.top)/box.height;
      const clamp=t=>Math.max(.01,Math.min(.99,t));
      const X=Math.round(100*clamp(.74*u+.26*x/innerWidth));
      const Y=Math.round(100*clamp(.74*v+.26*y/innerHeight));
      const desired=Math.hypot(u-.5,v-.5)<.09 ? (entry.angle ?? -44) :
        Math.round(Math.atan2(v-.5,u-.5)*180/Math.PI)+90;
      const delta=((desired-(entry.angle??desired))%360+540)%360-180;
      const angle=entry.angle===undefined ? desired : (entry.angle+Math.sign(delta)*Math.min(14,Math.abs(delta))+360)%360;
      if(Math.abs(delta)>14) request();
      if(entry.x===X && entry.y===Y && entry.angle===angle) continue;
      writes.push(()=>{
        node.style.setProperty("--light-x",X+"%");
        node.style.setProperty("--light-y",Y+"%");
        node.style.setProperty("--azimuth",angle+"deg");
        if(entry.h>90) {
          node.style.setProperty("--shade-x",Math.round((50-X)*.16)+"px");
          node.style.setProperty("--shade-y",Math.round(9-Y*.12)+"px");
        }
        Object.assign(entry,{x:X,y:Y,angle});
      });
    }
    for (const write of writes) write();
    if(Math.abs(px-x)+Math.abs(py-y)>.9) request();
  }
  function move(event) {
    if (event.pointerType!=="mouse" || (event.buttons && !plate?.hasAttribute("data-drag"))) return;
    pointer={x:event.clientX,y:event.clientY};
    request();
  }
  function leave(){pointer=null;request()}
  function tracking() {
    document.removeEventListener("pointermove",move,true);
    document.documentElement.removeEventListener("pointerleave",leave);
    window.removeEventListener("blur",leave);
    cancelAnimationFrame(frame);frame=0;pointer=last=null;
    if(motion.matches) {
      document.addEventListener("pointermove",move,{passive:true,capture:true});
      document.documentElement.addEventListener("pointerleave",leave);
      window.addEventListener("blur",leave);
    } else {
      for(const [n,e] of active) {
        for (const name of lighting) n.style.removeProperty(name);
        e.x=null;
      }
    }
  }
  tracking();
  motion.addEventListener("change",tracking);
  return ()=>{
    theme.disconnect();changes.disconnect();observer.disconnect();
    motion.removeEventListener("change",tracking);
    document.removeEventListener("pointermove",move,true);
    document.documentElement.removeEventListener("pointerleave",leave);
    window.removeEventListener("blur",leave);
    cancelAnimationFrame(frame);
    for (const n of active.keys()) release(n);
    document.removeEventListener("pointerdown",press,true);
    relax();
    dispose.forEach(stop=>stop());
    host.remove();
  };
}

let stop;
function sync() {
  if (enabled.matches && !contrast.matches) stop ??= mount();
  else { stop?.(); stop=null; }
}
enabled.addEventListener("change",sync);
contrast.addEventListener("change",sync);
sync();
