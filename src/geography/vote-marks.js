// Rendering only. Paths and vote counts come from the active geography.
function randomFor(key) {
  let seed=12345;
  for (const char of key) seed=Math.imul(seed ^ char.charCodeAt(0),16777619);
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
}
export async function density(ctx,group,rows) {
  // Keep point counts, seed and paint order independent of scheduling.
  let lastYield = performance.now();
  const pause = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
  const canvas=document.createElement("canvas"), scale=3;
  canvas.width=ctx.w*scale; canvas.height=ctx.h*scale;
  const paint=canvas.getContext("2d");
  const points=[],shuffle=randomFor("order");
  for (const {r,path,f,key} of rows) {
    if (performance.now() - lastYield > 12) {
      await pause();
      if (!group.node().isConnected) return;
      lastYield = performance.now();
    }
    const shape=new Path2D(path(f)),[[x,y],[right,bottom]]=path.bounds(f);
    const rnd=randomFor(key);
    for (const c of r.candidates) {
      const ink=document.documentElement.dataset.theme==="night" ? ctx.d3.interpolateRgb(ctx.color(c.party),"#efffff")(.32) : ctx.color(c.party);
      for(let i=0;i<Math.round(c.votes/500);i++){
        for(let j=0;j<512;j++) {
          const px=x+rnd()*(right-x),py=y+rnd()*(bottom-y);
          if (!paint.isPointInPath(shape,px,py)) continue;
          points.push([px,py,ink]);break;
        }
      }
    }
  }
  // A deterministic shuffle avoids painting one candidate systematically on top.
  paint.scale(scale,scale);
  paint.globalAlpha=.94;
  for(let i=points.length-1;i>=0;i--){
    if (i % 512 === 0 && performance.now() - lastYield > 12) {
      await pause();
      if (!group.node().isConnected) return;
      lastYield = performance.now();
    }
    const j=Math.floor(shuffle()*(i+1)),[x,y,ink]=points[j];
    points[j]=points[i];
    paint.fillStyle=ink;paint.beginPath();paint.arc(x,y,.75,0,Math.PI*2);paint.fill();
  }
  // Encode the full-resolution PNG off the interaction path.
  const blob = await new Promise(resolve => canvas.toBlob(resolve));
  if (!group.node().isConnected) return;
  if (!blob) throw new Error("Density layer could not be encoded");
  const url = await new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  if (group.node().isConnected)
    group.append("image").attr("width",ctx.w).attr("height",ctx.h)
      .attr("data-count",points.length).attr("href",url);
}
export function peaks(ctx,group,rows) {
  const marks=rows.filter(({r})=>r.candidates.length>1).map(({r,path,f})=>{
    const [x,y]=path.centroid(f);
    return {x,y,gap:r.candidates[0].votes-r.candidates[1].votes,color:ctx.color(r.candidates[0].party)};
  }).filter(d=>Number.isFinite(d.x+d.y)&&d.gap>0).sort((a,b)=>a.y-b.y);
  const max=ctx.d3.max(marks,d=>d.gap)||1;
  const height=Math.min(105,ctx.h*.16,...marks.map(d=>Math.max(6,d.y-6)*max/d.gap));
  const w=ctx.state.level==="town"?2.4:5;
  group.selectAll("path").data(marks).join("path").attr("fill",d=>d.color)
    .attr("fill-opacity",.88).attr("stroke",d=>d.color).attr("stroke-width",.45)
    .attr("d",d=>"M"+(d.x-w)+","+d.y+"h"+(2*w)+"L"+d.x+","+(d.y-height*d.gap/max)+"Z");
  ctx.peakMax=marks.length ? max : null;
}
