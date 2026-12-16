// The graticule and coast use the mainland projection. Offshore insets have their own scales.
const outlines = new WeakMap();
export function drawCoast(ctx, projection) {
  if (!["home","explore"].includes(document.documentElement.dataset.page)) return;
  const {topology,world,d3,w,h}=ctx;
  if(!outlines.has(topology)){
    const parts=topology.objects.counties.geometries.filter(g=>!["09007","09020","10016"].includes(g.properties.COUNTYCODE));
    outlines.set(topology,ctx.topojson.merge(topology,parts));
  }
  const path=d3.geoPath(projection)(outlines.get(topology));
  const plate=world.append("g").attr("class","cartographic-plate").attr("pointer-events","none").attr("aria-hidden","true");
  // Restrict coordinate markers to the central field, well clear of inset areas.
  if(w>720 && !ctx.dualMode) {
    const x0=projection([119.8,24])[0], x1=projection([122.4,24])[0];
    let crosses="";
    for(let i=239;i<=245;i++)for(let j=43;j<=51;j++){
      const [x,y]=projection([i/2,j/2]);
      if (x<Math.max(w*.24,x0-45) || x>Math.min(w*.74,x1+45) || y<24 || y>h-18)continue;
      crosses+="M"+(x-2.4)+","+y+"h4.8M"+x+","+(y-2.4)+"v4.8";
    }
    if(ctx.atlasDesktop?.matches && w>=950) {
      const lattice=plate.append("g").attr("class","map-graticule");
      for(let i=120;i<=122;i++) {
        const x=projection([i,24])[0];
        lattice.append("path").attr("d","M"+x+",34V"+(h-40));
        lattice.append("text").attr("x",x).attr("y",h-24).attr("text-anchor","middle").text(i+"° E");
      }
      for(let i=22;i<=25;i++) {
        const y=projection([121,i])[1];
        if(y>h-36 || y<34 || (!["winner","runner"].includes(ctx.state.metric) && y<184))continue;
        lattice.append("path").attr("d","M"+w*.274+","+y+"H"+w*.691);
        lattice.append("text").attr("x",w*.268).attr("text-anchor","end").attr("y",y+4).text(i+"° N");
      }
    }
    plate.append("path").attr("d",crosses).attr("class","sea-cross");
  }
  for(const size of [24,13,5]){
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
