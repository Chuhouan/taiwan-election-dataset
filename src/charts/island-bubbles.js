// Pack complete disks inside the coastline. All disks share one radius scale.
export function packIsland(nodes, outline, rect) {
  const step = Math.max(2.5,rect.height/150);
  const gap = 1.4;
  const cols = Math.ceil(rect.width / step);
  const rows = Math.ceil(rect.height / step);
  const cells = [];
  const grid = new Int32Array(rows*cols).fill(-1);
  const boundary = outline.map(([x,y],i)=>{
    const [ex,ey] = outline[(i+1)%outline.length];
    const dx=ex-x,dy=ey-y;
    return {x,y,dx,dy,inverseLength:1/(dx*dx+dy*dy || 1)};
  });
  for (let row=0; row<rows; row++) {
    const y=rect.y+row*step;
    const crossings=boundary.filter(e=>(e.y>y)!==(e.y+e.dy>y))
      .map(e=>e.x+(y-e.y)*e.dx/e.dy).sort((a,b)=>a-b);
    for(let i=0;i<crossings.length;i+=2){
      const first=Math.max(0,Math.ceil((crossings[i]-rect.x)/step));
      const last=Math.min(cols-1,Math.floor((crossings[i+1]-rect.x)/step));
      for(let col=first;col<=last;col++){
        const x=rect.x+col*step;
        let clearance=Infinity;
        for(const edge of boundary){
          const dx=x-edge.x,dy=y-edge.y;
          const t=Math.min(1,Math.max(0,(dx*edge.dx+dy*edge.dy)*edge.inverseLength));
          clearance=Math.min(clearance,(dx-t*edge.dx)**2+(dy-t*edge.dy)**2);
        }
        grid[row*cols+col]=cells.length;
        cells.push({row,col,x,y,clearance:Math.sqrt(clearance)});
      }
    }
  }
  const ordered=nodes.slice().sort((a,b)=>b.radius-a.radius);
  function fit(scale) {
    const room=Float32Array.from(cells,c=>c.clearance);
    const positions=[];
    for (const node of ordered) {
      const radius=node.radius*scale;
      let best=-1, score=Infinity;
      for(let i=0;i<cells.length;i++){
        if(room[i]<radius)continue;
        const c=cells[i];
        const distance=(c.x-node.ax)**2+(c.y-node.ay)**2;
        if(distance<score){best=i;score=distance;}
      }
      if(best<0)return null;
      const c=cells[best];
      positions.push({...node,x:c.x,y:c.y,radius});
      const reach=radius+gap+radius;
      // Only cells within two radii can constrain any remaining, smaller disk.
      const steps=Math.ceil(reach/step);
      const start=Math.max(0,c.col-steps), end=Math.min(cols-1,c.col+steps);
      for(let row=Math.max(0,c.row-steps);row<=Math.min(rows-1,c.row+steps);row++){
        for(let j=row*cols+start;j<=row*cols+end;j++){
          const i=grid[j];
          if(i<0 || room[i]<0)continue;
          const dx=cells[i].x-c.x,dy=cells[i].y-c.y;
          room[i]=Math.min(room[i],Math.sqrt(dx*dx+dy*dy)-radius-gap);
        }
      }
    }
    return positions;
  }
  let low=0,high=Math.min(1.6,rect.height/190),packed=null;
  for(let i=0;i<9;i++){
    const scale=(low+high)/2;
    const candidate=fit(scale);
    if(candidate){low=scale;packed=candidate;}
    else high=scale;
  }
  return {nodes:packed || [],scale:low};
}
