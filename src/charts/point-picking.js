// Resolve overlapping marks in the same screen space in which the user pointed.
// Read live SVG coordinates during axis transitions; only one transform per layer.
export function bindPointPicker(ctx, selection, visible = null) {
  const circles = selection.nodes();
  if (!circles.length) return;
  const layer = circles[0].parentNode;
  const points = visible ? circles.filter(el => visible.has(el.__data__.key)) : circles;
  const resolve = (x, y) => {
    const m = layer.getScreenCTM();
    if (!m) return [];
    let best = Infinity, hits = [];
    for (const el of points) {
      const cx = el.cx.baseVal.value, cy = el.cy.baseVal.value;
      const dx = m.a*cx + m.c*cy + m.e - x, dy = m.b*cx + m.d*cy + m.f - y;
      const distance = dx*dx + dy*dy;
      if (distance < best - 1e-7) { best = distance; hits = [el]; }
      else if (Math.abs(distance - best) < 1e-7) hits.push(el);
    }
    return hits;
  };
  let press;
  for (const circle of circles) circle.resolvePoint = resolve;
  selection.on("pointerdown.pick", e => { press = [e.clientX,e.clientY]; });
  layer.resolvePress = e => {
    const xy = press && Math.abs(e.clientX-press[0])<1 && Math.abs(e.clientY-press[1])<1
      ? press : [e.clientX,e.clientY];
    press = null;
    return resolve(...xy);
  };
}

const resolved = new WeakMap();
export function pointTarget(event, target) {
  if (!target || event.type==="keydown" || (event.type==="click" && !event.detail)) return target;
  if (resolved.has(event)) return resolved.get(event);
  const layer = target.parentNode;
  if (!layer?.resolvePress || !target.matches(".scatter-dot,.ternary-dot,.accessible-symbol,.ternary-extreme")) return target;
  const pick = target.resolvePoint || layer.querySelector(".scatter-dot,.ternary-dot")?.resolvePoint;
  if (!pick) return target;
  const hits = event.type === "click" ? layer.resolvePress(event) : pick(event.clientX,event.clientY);
  const hit = hits[0] || target;
  if (event.type === "click" && hits.length>1) {
    const menu = document.createElement("div");
    menu.popover="auto";
    menu.className="point-choices";
    menu.setAttribute("aria-label","重疊地區");
    const label=document.createElement("strong");
    label.textContent="選擇重疊地區";
    menu.append(label);
    for (const el of hits) {
      const option=document.createElement("button");
      option.type="button";
      option.textContent=(el.getAttribute("aria-label") || el.dataset.regionKey).split("；")[0];
      option.onclick=()=>{ menu.hidePopover(); el.dispatchEvent(new MouseEvent("click",{bubbles:true})); };
      menu.append(option);
    }
    menu.style.left=Math.max(8,Math.min(innerWidth-264,event.clientX))+"px";
    menu.style.top=Math.max(8,Math.min(innerHeight-270,event.clientY))+"px";
    menu.ontoggle=()=>{if(!menu.matches(":popover-open"))menu.remove()};
    document.body.append(menu);
    menu.showPopover();
    event.stopImmediatePropagation();
    resolved.set(event,null);
    return null;
  }
  resolved.set(event,hit);
  return hit;
}
