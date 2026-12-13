// Keep the pointer clear of the reading, including when the plot is partly scrolled.
export function placeTip(tip, event, row) {
  const host = tip.offsetParent.getBoundingClientRect();
  const w = tip.offsetWidth, h = tip.offsetHeight;
  const x = event.clientX - host.left, y = event.clientY - host.top;
  const minY = Math.max(10, 10-host.top);
  const maxY = Math.min(innerHeight-host.top, host.height)-h-10;
  const left = Math.max(10,Math.min(host.width-w-10, x+w+32 < host.width ? x+21 : x-w-21));
  const top = Math.max(minY,Math.min(maxY,y-h*.42));
  tip.style.transform = "translate3d(" + Math.round(left) + "px," + Math.round(top) + "px,0)";
  tip.dataset.place = row.id ?? row.county+"/"+row.town;
}

export function prepareTip(tip, event, row, ctx) {
  const current = tip.querySelector(".tip-current");
  if (current && ctx.state.chart === "map" && ctx.state.metric === "winner") {
    current.textContent = "有效票 " + ctx.fmt(row.total);
  }
  tip.querySelectorAll(".tip-row").forEach((el,i) => {
    const c = row.candidates[i];
    el.style.setProperty("--proportion", c.share + "%");
    el.style.setProperty("--series", ctx.color(c.party));
  });
  tip.hidden = false;
  tip.classList.add("plot-reading");
  if (tip.offsetParent) placeTip(tip,event,row);
}
