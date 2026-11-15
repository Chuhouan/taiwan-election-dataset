import { animateMotion } from "../core/motion.js";

/** A reserved reading band, outside both plotting panes and their legends. */
export function installLinkedReading(ctx) {
  const $ = ctx.$,
    finding = $("#finding");
  const band = document.createElement("section");
  band.className = "linked-reading-band";
  band.setAttribute("aria-label", "地區聯動讀數");
  band.innerHTML =
    '<div id="linked-reading" aria-live="off"><header><strong class="linked-place"></strong><span class="linked-votes"></span></header><div class="linked-panes"></div></div><details class="reading-findings"><summary>本圖發現</summary><div></div></details>';
  finding.before(band);
  band.querySelector("details > div").append(finding);
  let previousKey = "";
  function pane(title, parts) {
    const section = document.createElement("div");
    section.className = "linked-side";
    const label = document.createElement("small");
    label.textContent = title;
    const values = document.createElement("div");
    values.className = "linked-parts";
    for (const text of parts) {
      const span = document.createElement("span");
      span.className = "linked-part";
      span.textContent = text;
      values.append(span);
    }
    section.append(label, values);
    return section;
  }
  ctx.showLinkedReading = (r) => {
    const host = $("#linked-reading"),
      active = !!r;
    document.body.classList.toggle("has-linked-reading", active);
    band.classList.toggle(
      "reading-dual",
      !!ctx.dualMode && ctx.dualFocus === "both",
    );
    band.style.setProperty("--reading-split", ctx.dualSplit + "%");
    const place = host.querySelector(".linked-place"),
      votes = host.querySelector(".linked-votes"),
      panes = host.querySelector(".linked-panes");
    if (!active) {
      place.textContent = "移到地區查看完整讀數";
      votes.textContent = "點選固定查看；不改變分析範圍";
      panes.replaceChildren(
        pane(ctx.dualMode ? "共享選舉與範圍" : "地區結果", [
          ctx.dualMode
            ? "左右兩側會同步讀取同一地區"
            : "地區名稱、指標與有效票會顯示在這裡",
        ]),
      );
      previousKey = "";
      return;
    }
    const key = ctx.keyOf(r);
    place.textContent = ctx.areaName(r, true);
    votes.textContent =
      (key === ctx.state.key ? "固定查看 · " : ctx.records[ctx.state.key]
        ? "游標讀數 · 固定：" + ctx.areaName(ctx.records[ctx.state.key]) + "（移開還原） · " : "游標讀數 · ") +
      "有效票 " +
      ctx.fmt(r.total);
    const candidates = ctx
      .candidateOrder(r)
      .slice(0, 3)
      .map((c) => c.name + " " + ctx.pct((c.votes / r.total) * 100));
    const graph =
      ["ternary", "small"].includes(ctx.state.chart) && !ctx.isLeg()
        ? candidates
        : [ctx.chartReading(r)];
    const sections = [];
    if (ctx.dualMode && ctx.dualFocus !== "chart")
      sections.push(pane("地圖讀數", [ctx.markReadout(r).text]));
    if (!ctx.dualMode || ctx.dualFocus !== "map")
      sections.push(
        pane(
          ctx.dualMode
            ? "圖表讀數"
            : ctx.state.chart === "ternary"
              ? "每點一地區 · 三位候選人有效票占比"
              : "目前圖形讀數",
          graph,
        ),
      );
    panes.replaceChildren(...sections);
    if (key !== previousKey)
      animateMotion(
        host,
        "reading",
        [
          { backgroundColor: "var(--surface-filter)" },
          { backgroundColor: "transparent" },
        ],
        "hover",
      );
    previousKey = key;
  };
  const selector =
    "#map .geo,#scatter [data-region-key],.bubble-rank-row,.region-row,.district-geo";
  document.addEventListener("pointerover", (event) => {
    const node = event.target.closest?.(selector),
      key =
        node?.dataset.regionKey || node?.dataset.key || node?.dataset.region;
    if (key) ctx.showLinkedReading(ctx.records?.[key]);
  });
  document.addEventListener("pointerout", (event) => {
    const node = event.target.closest?.(selector);
    if (node && !node.contains(event.relatedTarget))
      ctx.showLinkedReading(ctx.records?.[ctx.state.key]);
  });
  ctx.showLinkedReading();
}
