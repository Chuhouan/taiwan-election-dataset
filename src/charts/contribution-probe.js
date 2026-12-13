/** Snap to an observed rank. Hover is transient, click retains the reading. */
export function contributionProbe(ctx, svg, points, rowRanks) {
  const table = ctx.$("#contribution-table tbody");
  const status = ctx.$("#contribution-pin");
  const marks = svg.append("g").attr("class","vote-probe").attr("pointer-events","none").attr("display","none");
  const guide = marks.append("path").attr("stroke","currentColor").attr("fill","none")
    .attr("stroke-dasharray","2,3").attr("opacity",.6);
  const dot = marks.append("circle").attr("r",5).attr("fill","var(--paper)")
    .attr("stroke","var(--ink)").attr("stroke-width",2);
  const bubble = marks.append("g");
  bubble.append("rect").attr("width",215).attr("height",79).attr("rx",6).attr("fill","var(--ink)");
  const labels = [19,45,65].map((y,i) => bubble.append("text").attr("x",13).attr("y",y)
    .style("fill","var(--paper)").style("font-size",i===1?"17px":"12px")
    .style("font-weight",i===1?700:500).style("font-variant-numeric","tabular-nums"));
  const groups = new Map();
  Array.from(table.rows).forEach((row,i) => {
    const rank = rowRanks[i];
    if (!groups.has(rank)) groups.set(rank, []);
    groups.get(rank).push(row);
  });
  let current = -1, pinned = -1;
  function display(i) {
    if (i === current) return;
    groups.get(current)?.forEach(r => r.classList.remove("reading"));
    current = i;
    marks.attr("display",i<0?"none":null);
    if (i < 0) return;
    groups.get(i)?.forEach(r => r.classList.add("reading"));
    const {x,y,lines} = points[i];
    guide.attr("d","M75," + y + "H" + x + "V220");
    dot.attr("cx",x).attr("cy",y);
    bubble.attr("transform","translate(" + (x > 640 ? x-231 : x+16) + "," + Math.max(12,Math.min(138,y-40)) + ")");
    labels.forEach((label,index) => label.text(lines[index]));
  }
  function lock(i) {
    pinned = i === pinned ? -1 : i;
    status.hidden = pinned < 0;
    status.textContent = pinned < 0 ? "" : "已固定 " + points[pinned].lines[0] + " ×";
    display(pinned);
  }
  status.onclick = () => lock(-1);
  function nearest(event) {
    const {x:px,y:py} = new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.node().getScreenCTM().inverse());
    if (px<72 || px>880 || py<8 || py>230) return pinned;
    // Both plots use equally spaced ranks, including band padding.
    const step = points.length > 1 ? points[1].x - points[0].x : 1;
    return Math.max(0, Math.min(points.length-1, Math.round((px-points[0].x)/step)));
  }
  svg.on("pointermove.probe",event=>display(nearest(event)))
    .on("pointerleave.probe",()=>display(pinned))
    .on("click.probe",event=>lock(nearest(event)));
  table.onpointerover = event => {
    const row = event.target.closest("tr");
    if (row) display(rowRanks[row.sectionRowIndex]);
  };
  table.onpointerleave = () => display(pinned);
  table.onclick = event => {
    const row = event.target.closest("tr");
    if (row) lock(rowRanks[row.sectionRowIndex]);
  };
}
