import "../styles/atlas-land.css";

// Exact XYZ 9/426–429/218–224 image edges, projected into the SVG scene.
const nw = [119.53125, 25.799891182088334], se = [122.34375, 21.289374355860424];
const east = new Set(["10017","65000","10002","10015","10014","10008","10013","64000"]);
const split = ["09007","09020","10016"];
const offset = {"10010":[25,6],"65000":[26,4],"10014":[4,4],"64000":[7,-4],"10015":[4,-3]};
const clamp = (v,lo,hi)=>Math.max(lo,Math.min(hi,v));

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

  // County names sit on the sea, never on a competing patchwork of town colours.
  // Resolve vertical collisions independently on each coast, keeping anchor order.
  ctx.coastalLabels = (labels,boxes) => {
    const {world,transform:t,w,h,state:s} = ctx;
    if(!atlasDesktop.matches || ctx.dualMode || w<930 || h<400 || t.k>1.01 ||
       Math.abs(t.x)+Math.abs(t.y)>2 || !s.labels || s.county || s.brushed.length ||
       s.cartography.labels==="sparse" || !labels[0]?.classList.contains("county-label"))return;
    const main = labels.filter(n=>!split.includes(n.__data__.properties.COUNTYCODE));
    const height = h-70, mid=w*.49, span=height*.27, unit=height/600;
    const left=Math.max(Math.min(190,w*.22)+w*.04+79,mid-span-32);
    const right=Math.min(w*.71-74, mid+span+33);
    if(right<mid+span-8 || left>mid-span-6)return;
    const placed = new Set(), points=[];
    for (const n of main) {
      const code = n.__data__.properties.COUNTYCODE;
      const [dx,dy]=offset[code]||[0,0];
      const [x,y]=t.apply([+n.dataset.x+dx*unit,+n.dataset.y+dy*unit]);
      const side=east.has(code)?1:-1;
      const key=ctx.geoKey(n.__data__);
      const active=key===s.key || key===ctx.hoveredLabelKey;
      points.push({x,y,side,active,n,code,key});
    }
    for (const side of [-1,1]) {
      const items=points.filter(p=>p.side===side).sort((a,b)=>a.y-b.y);
      const gap=clamp(height*.054,h<480?24:27,40);
      let prev=(side===1?92:65)-gap;
      for (const p of items) {
        // Taper the two columns with the island's long axis.
        p.tx = side===1 ? right - Math.max(0,(p.y/h-.3))*span*.94
          : left + Math.max(0,.51-p.y/h)*span*1.19;
        p.ty=Math.max(prev+gap,p.y);
        prev=p.ty;
      }
      prev=h-32+gap;
      for (const p of items.reverse()) {
        p.ty=Math.min(prev-gap,p.ty);
        prev=p.ty;
        const {x,y,n,active}=p;
        if (side < 0) for(const [a,b,c,d] of boxes) {
          if(a===0 && p.ty-11 < d && p.ty+11>b && p.tx-72<c)
            p.tx=Math.min(x-14,c+74);
        }
        const {tx,ty}=p;
        // Shift past the caption/legend rather than dropping a northern label
        // onto the island. Reserve the following label's vertical slot.
        const x0=tx+side*10;
        const box=[x0+(side<0?-62:0),ty-11,x0+(side>0?62:0),ty+11];
        if(boxes.some(([a,b,c,d])=>box[0]<c && box[2]>a && box[1]<d && box[3]>b))continue;
        placed.add(n);
        boxes.push(box);
        n.removeAttribute("display");
        n.classList.add("at-coast");
        n.classList.remove("on-land");
        n.classList.toggle("selected-label",active);
        n.setAttribute("text-anchor",side<0?"end":"start");
        n.setAttribute("transform","translate("+x0+","+(ty+5)+")");
        p.elbow=x+side*Math.min(Math.abs(tx-x)*.8,Math.abs(ty-y)*1.15);
      }
    }
    const layer=world.selectAll("g.atlas-leaders").data([null]).join("g")
      .attr("class","atlas-leaders").attr("pointer-events","none").attr("aria-hidden",true);
    const lines=layer.selectAll("g").data(points.filter(p=>placed.has(p.n)),d=>d.key)
      .join(enter=>{const group=enter.append("g"); group.append("path"); group.append("circle");return group;})
      .classed("is-current",p=>p.active);
    lines.select("path").attr("d",p=>"M"+p.x+","+p.y+"L"+p.elbow+","+p.ty+"H"+p.tx);
    lines.select("circle").attr("cx",p=>p.x).attr("cy",p=>p.y).attr("r",p=>p.active?3.7:2.1);
    return placed;
  };
}
