// Optical surface only. The filter samples the backdrop; election marks and
// text stay in the normal foreground painting and hit-testing paths.
const ns = "http://www.w3.org/2000/svg";
const targets = [
  ".cover-right", ".cover-enter", ".app-header", ".app-header .election-select",
  ".app-header .search-wrap", ".map-controls", "#atlas-plate", ".bubble-reading",
  ".election-picker", ".distribution-choices", "#search-results", ".scoreboard",
  ".workspace-more>div", ".research-menu-items", "#metric-popover",
  "#ternary-navigation", "#legend", "#election-register",
].join(",");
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
  const resolution = Math.min(1, 560/Math.max(w,h), 240/Math.min(w,h));
  const cols = canvas.width = Math.ceil(w*resolution);
  const rows = canvas.height = Math.ceil(h*resolution);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(cols,rows), pixels = img.data;
  const r = Math.min(w/2,h/2,radius);
  const lip = Math.min(r,Math.max(8,Math.min(w,h)*.067),24);
  for (let j=0,k=0;j<rows;j++) {
    const y=(j+.5)*h/rows-h/2, dy=Math.abs(y)-h/2+r;
    for (let i=0;i<cols;i++,k+=4) {
      const x=(i+.5)*w/cols-w/2, dx=Math.abs(x)-w/2+r;
      const nx=Math.max(dx,0), ny=Math.max(dy,0);
      const length=Math.sqrt(nx*nx+ny*ny);
      const t=Math.min(1,Math.max(0,(r-length)/lip));
      const offset=length ? 126*Math.pow(1-t,2)*(1+1.8*t)/length : 0;
      pixels[k]=128-Math.sign(x)*nx*offset;
      pixels[k+1]=128-Math.sign(y)*ny*offset;
      pixels[k+2]=255*t*t*(3-2*t);
      pixels[k+3]=255;
    }
  }
  ctx.putImageData(img,0,0);
  return {url:canvas.toDataURL(),scale:lip*2.35};
}

function refractor(id,w,h,r,cache) {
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
    svg("feGaussianBlur",{in:"SourceGraphic",stdDeviation:Math.min(10,r*.5),edgeMode:"duplicate",result:"soft"}),
    svg("feComposite",{in:"soft",in2:"mask",operator:"in",result:"centre"}),
    svg("feComposite",{in:"centre",in2:"rim",operator:"over"})
  );
  return filter;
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
    for (const key of ["--refraction",...lighting]) node.style.removeProperty(key);
  }

  // Only create a field on first show or a genuine size change. Hidden
  // dialogs and previous charts must not retain their GPU resources.
  const observer=new ResizeObserver(entries=>{
    for (const {target:node,borderBoxSize} of entries) {
      const box=borderBoxSize[0];
      const w=Math.round(box.inlineSize), h=Math.round(box.blockSize);
      const radius=parseFloat(getComputedStyle(node).borderTopLeftRadius);
      const strip=node.matches(".app-header");
      if (!node.isConnected || w<16 || h<16 || (!strip && !radius) ||
          (node.id==="legend" && !node.closest(".seats-overview"))) {
        release(node); continue;
      }
      let entry=active.get(node);
      if (entry && entry.w===w && entry.h===h && entry.radius===radius) continue;
      release(node);
      entry={w,h,radius};
      active.set(node,entry);
      node.dataset.optic = strip ? "bar" : "glass";
      if (!strip && canBend && w*h<1100000) {
        try {
          const id="atlas-lens-"+(++next);
          entry.filter=refractor(id,w,h,radius,fields);
          host.append(entry.filter);
          node.style.setProperty("--refraction","url(#"+id+") saturate(135%)");
        } catch { /* The default CSS blur remains available. */ }
      }
      if (pointer) request();
    }
  });
  function watch(root) {
    if (root.matches(targets)) observer.observe(root);
    if(root.childElementCount) root.querySelectorAll(targets).forEach(n=>observer.observe(n));
  }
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
      const box=node.getBoundingClientRect();
      if (!box.width || box.bottom<0 || box.top>innerHeight) continue;
      const u=(x-box.left)/box.width, v=(y-box.top)/box.height;
      const clamp=t=>Math.max(.01,Math.min(.99,t));
      const X=Math.round(100*clamp(.74*u+.26*x/innerWidth));
      const Y=Math.round(100*clamp(.74*v+.26*y/innerHeight));
      const angle=Math.hypot(u-.5,v-.5)<.057 ? (entry.angle ?? -44) :
        Math.round(Math.atan2(v-.5,u-.5)*180/Math.PI)+90;
      if(entry.x===X && entry.y===Y && entry.angle===angle) continue;
      writes.push(()=>{
        node.style.setProperty("--light-x",X+"%");
        node.style.setProperty("--light-y",Y+"%");
        node.style.setProperty("--azimuth",angle+"deg");
        if(entry.filter && entry.h>90) {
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
    if (event.pointerType!=="mouse" || event.buttons) return;
    pointer={x:event.clientX,y:event.clientY};
    request();
  }
  function leave(){pointer=null;request()}
  function tracking() {
    document.removeEventListener("pointermove",move);
    document.documentElement.removeEventListener("pointerleave",leave);
    window.removeEventListener("blur",leave);
    cancelAnimationFrame(frame);frame=0;pointer=last=null;
    if(motion.matches) {
      document.addEventListener("pointermove",move,{passive:true});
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
    changes.disconnect();observer.disconnect();
    motion.removeEventListener("change",tracking);
    document.removeEventListener("pointermove",move);
    document.documentElement.removeEventListener("pointerleave",leave);
    window.removeEventListener("blur",leave);
    cancelAnimationFrame(frame);
    for (const n of active.keys()) release(n);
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
