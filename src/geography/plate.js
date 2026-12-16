// The coast follows the mainland projection. Offshore insets use their own scales.
const outlines = new WeakMap();
export function drawCoast(ctx, projection) {
  if (!["home","explore"].includes(document.documentElement.dataset.page)) return;
  const {topology,world,d3,w}=ctx;
  if(!outlines.has(topology)){
    const parts=topology.objects.counties.geometries.filter(g=>!["09007","09020","10016"].includes(g.properties.COUNTYCODE));
    outlines.set(topology,ctx.topojson.merge(topology,parts));
  }
  const path=d3.geoPath(projection)(outlines.get(topology));
  const plate=world.append("g").attr("class","cartographic-plate").attr("pointer-events","none").attr("aria-hidden","true");
  for(const size of [7,2]){
    plate.append("path").attr("class","coastal-wash").attr("d",path)
      .attr("stroke-width",size).attr("stroke-linejoin","round").attr("vector-effect","non-scaling-stroke");
  }
  if(w>=760 && !ctx.dualMode) {
    const x=w-48,y=ctx.atlasDesktop?.matches ? 118 : 46;
    const rose=ctx.mapSvg.append("g").attr("class","north-mark").attr("aria-hidden","true")
      .attr("pointer-events","none").attr("transform","translate("+x+" "+y+")");
    rose.append("text").attr("y",-21).attr("text-anchor","middle").text("N");
    rose.append("path").attr("d","M0 -14L-6 9L0 5L6 9ZM0 -14V5M-12 0H-5M5 0H12M0 9V14")
      .attr("stroke","currentColor").attr("fill","none").attr("stroke-width",1);
    rose.append("path").attr("d","M0 -14L-6 9L0 5Z").attr("fill","currentColor");
  }
}
