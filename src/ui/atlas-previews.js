// Navigation thumbnails use the current ballot and scope. All geometry is rebuilt
// only on deliberate dwell, outside the pointer target and the chart render loop.
export function installAtlasPreviews(ctx) {
  const { $ } = ctx;
  const root = $(".atlas-tabs"),
    preview = document.createElement("div");
  preview.className = "atlas-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.hidden = true;
  root.after(preview);
  let timer;
  function close() {
    clearTimeout(timer);
    timer=undefined;
    preview.hidden = true;
  }
  function start(button) {
    close();
    if (
      !ctx.atlasDesktop.matches ||
      !ctx.data ||
      button.disabled ||
      (button.matches(".active") && ctx.atlasView !== "compare")
    )
      return;
    if (button.closest(".distribution-choices") || button.parentElement.matches("details[open]")) return;
    const request = timer = setTimeout(async () => {
      const module = await import("./atlas-thumbnail.js").catch(()=>null);
      if(!module || request!==timer || !button.isConnected) return;
      const rows = ctx.scoped();
      if (!rows.length) return;
      const key = button.dataset.chart || "scatter";
      const sketch = module.draw(ctx, key, rows);
      if (!sketch) return;
      const caption = document.createElement("span");
      caption.textContent = sketch.metric;
      preview.replaceChildren(sketch.svg, caption);
      const box = button.getBoundingClientRect();
      preview.style.left = Math.max(12, box.left + box.width / 2 - 116) + "px";
      preview.style.top = box.bottom + 3 + "px";
      preview.hidden = false;
    }, 310);
  }
  for (const tab of root.querySelectorAll("button,.distribution-menu>summary")) {
    tab.addEventListener("pointerenter", () => start(tab));
    tab.addEventListener("pointerleave", close);
    tab.addEventListener("pointerdown", close);
    tab.addEventListener("click", close);
  }
  window.addEventListener("scroll", close, { passive: true });
  window.addEventListener("blur", close);
  window.addEventListener("resize", close);
}
