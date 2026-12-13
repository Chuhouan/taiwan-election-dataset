import { animateMotion, motionDuration } from "../core/motion.js";

const keyOf = (node) => node.dataset.region || node.dataset.regionKey;
const valueOf = (node) => node.querySelector(".row-value,.bubble-row-values");
export function installRankMotion(ctx) {
  ctx.captureRankRows = (nodes) =>
    new Map(
      nodes.map((node, index) => {
        const rect = node.getBoundingClientRect(),
          value = valueOf(node)?.cloneNode(true);
        value
          ?.querySelectorAll(".rank-value-previous")
          .forEach((n) => n.remove());
        return [keyOf(node), { rect, index, html: value?.innerHTML }];
      }),
    );
  ctx.fadeRankExit = (nodes) => {
    if (!motionDuration("hover")) return;
    const exiting = nodes.map(node => ({node, rect: node.getBoundingClientRect()}));
    for (const {node,rect} of exiting) {
      if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) continue;
      const ghost = node.cloneNode(true);
      ghost.classList.remove("region-row", "bubble-rank-row");
      ghost.classList.add("rank-exit");
      ghost.removeAttribute("data-region");
      ghost.removeAttribute("data-region-key");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, {
        position: "fixed",
        left: rect.left + "px",
        top: rect.top + "px",
        width: rect.width + "px",
        height: rect.height + "px",
        zIndex: 32,
        pointerEvents: "none",
      });
      document.body.append(ghost);
      animateMotion(
        ghost,
        "rank-exit",
        [{ opacity: 0.7 }, { opacity: 0 }],
        "hover",
      )
        ?.finished.finally(() => ghost.remove())
        .catch(() => {});
    }
  };
  ctx.animateRankRows = (nodes, before) => {
    if (!nodes.length || !motionDuration("hover")) return;
    const moved = [];
    const parent = nodes[0].parentElement;
    for (const animation of parent.getAnimations({subtree:true}))
      if (animation.id.startsWith("atlas-rank")) animation.cancel();
    const bounds=parent.getBoundingClientRect();
    if (!bounds.width) return;
    const lower=Math.min(innerHeight,bounds.bottom), upper=Math.max(0,bounds.top);
    // Measure before making changes. Only rows inside the scrollport animate.
    const rows=nodes.map((node,index)=>({node,index,rect:node.getBoundingClientRect()}));
    rows.forEach(({node,index,rect}) => {
      if(rect.bottom < upper || rect.top > lower) return;
      const old = before.get(keyOf(node));
      if (old) {
        const delta = old.rect.top - rect.top;
        if (Math.abs(delta) > 1)
          animateMotion(
            node,
            "rank-move",
            [{ transform: `translateY(${delta}px)` }, { transform: "none" }],
            "layout",
          );
        moved.push({ node, delta: Math.abs(old.index - index) });
        const value = valueOf(node);
        value
          ?.querySelectorAll(".rank-value-previous")
          .forEach((n) => n.remove());
        if (
          value &&
          old.html !== value.innerHTML &&
          old.html &&
          motionDuration("hover")
        ) {
          const previous = document.createElement("span");
          previous.className = "rank-value-previous";
          previous.innerHTML = old.html;
          previous.setAttribute("aria-hidden", "true");
          value.append(previous);
          animateMotion(
            previous,
            "rank-value",
            [{ opacity: 1 }, { opacity: 0 }],
            "hover",
          )
            ?.finished.finally(() => previous.remove())
            .catch(() => {});
        }
      } else
        animateMotion(
          node,
          "rank-enter",
          [{ opacity: 0.15 }, { opacity: 1 }],
          "panel",
        );
    });
    if (before.size === nodes.length)
      for (const { node, delta } of moved
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 3))
        if (delta >= 3)
          animateMotion(
            node,
            "rank-emphasis",
            [
              { backgroundColor: "var(--surface-filter)" },
              { backgroundColor: "transparent" },
            ],
            "panel",
            { delay: motionDuration("layout") },
          );
  };
}
