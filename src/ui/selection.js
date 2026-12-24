import { pointTarget } from "../charts/point-picking.js";
export function installSelection(ctx) {
  const targetSelector =
    "#map .geo,#map .vote-symbol,#scatter [data-region-key],#scatter [data-region-keys],.bubble-rank-row,#map-notes [data-region-key],.region-row,.district-geo";
  let index = new Map(),
    marked = new Set(),
    hover = [];
  const keysFor = (node) =>
    (
      node.dataset.regionKeys ||
      node.dataset.regionKey ||
      node.dataset.key ||
      node.dataset.region ||
      ""
    )
      .split(",")
      .filter(Boolean);
  function clearHover() {
    for (const node of marked) {
      node.classList.remove("linked-region", "linked-parent");
    }
    marked.clear();
  }
  function applyHover() {
    clearHover();
    for (const key of hover) {
      const r = ctx.records?.[key];
      for (const node of index.get(key) || []) {
        node.classList.add("linked-region");
        marked.add(node);
      }
      if (!r) continue;
      const parent = r.county + "/000";
      if (r.town !== "000" || ctx.isLeg()) {
        for (const node of index.get(parent) || []) {
          node.classList.add("linked-parent");
          marked.add(node);
        }
      } else if (!ctx.isLeg()) {
        for (const [child, nodes] of index)
          if (child.startsWith(r.county + "/") && child !== key)
            for (const node of nodes) {
              node.classList.add("linked-parent");
              marked.add(node);
            }
      }
    }
  }
  ctx.setRegionHover = (value) => {
    const next = Array.isArray(value) ? value : value ? [value] : [];
    if (next.join(",") === hover.join(",")) return;
    hover = next;
    applyHover();
  };
  ctx.refreshLinkedMarks = () => {
    clearHover();
    index = new Map();
    for (const node of document.querySelectorAll(targetSelector)) {
      const keys = keysFor(node);
      for (const key of keys) {
        if (!index.has(key)) index.set(key, new Set());
        index.get(key).add(node);
      }
      node.classList.toggle(
        "pinned-selection",
        !!ctx.state.key && keys.includes(ctx.state.key),
      );
    }
    applyHover();
  };
  document.addEventListener("pointerover", (event) => {
    const node = event.target.closest?.(targetSelector);
    if (node) ctx.setRegionHover(keysFor(pointTarget(event,node)));
  });
  document.addEventListener("pointerout", (event) => {
    const node = event.target.closest?.(targetSelector);
    if (node && !node.contains(event.relatedTarget) && !event.relatedTarget?.closest?.(targetSelector)) ctx.setRegionHover("");
  });
  document.addEventListener("focusin", (event) => {
    const node = event.target.closest?.(targetSelector);
    if (node) ctx.setRegionHover(keysFor(node));
  });
  document.addEventListener("focusout", (event) => {
    if (event.target.closest?.(targetSelector)) ctx.setRegionHover("");
  });
  ctx.useCountyScope = code => {
    if(!ctx.valid(ctx.records[code+"/000"]))return;
    if([...ctx.groupSelection.a,...ctx.groupSelection.b].some(k=>ctx.records[k]?.town==="000")){
      ctx.toast("A/B 目前比較縣市，請先清除分組再切到鄉鎮"); return;
    }
    ctx.saveRange?.();
    ctx.state.county=code;ctx.state.level="town";
    if (!ctx.hasConditions()) ctx.state.brushed=[];
    ctx.selectRegion(code+"/000",false);
  };
  ctx.clearInspection = () => {
    ctx.state.key = "";
    ctx.state.inspection = false;
    ctx.setRegionHover("");
    ctx.updateUI();
  };
}
