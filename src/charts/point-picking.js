// Resolve overlapping marks in the same screen space in which the user pointed.
// Read live SVG coordinates during axis transitions; only one transform per layer.
export function bindPointPicker(ctx, selection, visible = null, insideOnly = false) {
  const circles = selection.nodes();
  if (!circles.length) return;
  const layer = circles[0].parentNode;
  const points = visible ? circles.filter(el => visible.has(el.__data__.key)) : circles;
  // For a settled layer only the screen transform changes. Keep a compact
  // coordinate array; fall back to live SVG values during a keyed axis tween.
  const coords = new Float64Array(points.length * 2);
  let cached = false;
  const resolve = (x, y) => {
    const m = layer.getScreenCTM();
    if (!m) return [];
    let best = Infinity, hits = [];
    if (!cached) {
      for (let i=0; i<points.length; i++) {
        coords[2*i] = points[i].cx.baseVal.value;
        coords[2*i+1] = points[i].cy.baseVal.value;
      }
      cached = !layer.hasAttribute("data-moving");
    }
    const {a,b,c,d,e,f} = m;
    for (let i=0; i<points.length; i++) {
      const el = points[i], cx = coords[i*2], cy = coords[i*2+1];
      const dx = a*cx + c*cy + e - x, dy = b*cx + d*cy + f - y;
      const distance = dx*dx + dy*dy;
      if (insideOnly) {
        if (distance > best + 1e-7) continue;
        const screenRadius = Math.hypot(a,b) * el.r.baseVal.value;
        if (distance > screenRadius * screenRadius) continue;
      }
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
  if (!layer?.resolvePress || !target.matches(".scatter-dot,.ternary-dot,.accessible-symbol,.ternary-extreme,.vote-symbol")) return target;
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
