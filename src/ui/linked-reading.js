import { pointTarget } from "../charts/point-picking.js";
import { partyIcon } from "./party-emblems.js";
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
  let previousKey = "", dialogPointer;
  // Closing a popover can put a different point under a stationary pointer.
  // Wait for a deliberate move before replacing the fixed reading.
  document.addEventListener("pointerdown", event => {
    dialogPointer = event.target.closest?.("dialog") ? [event.clientX,event.clientY] : null;
  }, true);
  function stationary(event) {
    return dialogPointer && event.clientX === dialogPointer[0] && event.clientY === dialogPointer[1];
  }
  document.addEventListener("pointermove", event => {
    if (dialogPointer && !stationary(event)) dialogPointer = null;
  }, true);
  function pane(title, parts) {
    const section = document.createElement("div");
    section.className = "linked-side";
    const label = document.createElement("small");
    label.textContent = title;
    const values = document.createElement("div");
    values.className = "linked-parts";
    for (const part of parts) {
      const span = document.createElement("span");
      span.className = "linked-part";
      if (typeof part === "string") span.textContent = part;
      else {
        span.insertAdjacentHTML("afterbegin", partyIcon(part.party));
        span.append(part.text);
      }
      values.append(span);
    }
    section.append(label, values);
    return section;
  }
  let lastRow, lastEpoch;
  ctx.showLinkedReading = (r) => {
    if (lastRow===r && lastEpoch===ctx.renderEpoch && !ctx.renderingUI && lastEpoch!=null) return;
    lastRow=r;
    ctx.readAtlasPlate?.(r);
    if (ctx.state.chart === 'small' && !ctx.isLeg()) ctx.readSmallRegion?.(r);
    lastEpoch=ctx.renderEpoch;
    if (ctx.state.chart==="bubble") ctx.readBubble?.(r);
    const host = $("#linked-reading"),
      active = !!r;
    document.body.classList.toggle("has-linked-reading", active);
    const findings = band.querySelector(".reading-findings");
    if (findings.dataset.inline !== String(!active && !ctx.dualMode)) {
      findings.dataset.inline = String(!active && !ctx.dualMode);
      findings.open = !active && !ctx.dualMode;
    }
    band.classList.toggle(
      "reading-dual",
      !!ctx.dualMode && ctx.dualFocus === "both",
    );
    band.style.setProperty("--reading-split", ctx.dualSplit + "%");
    const place = host.querySelector(".linked-place"),
      votes = host.querySelector(".linked-votes"),
      panes = host.querySelector(".linked-panes");
    if (!active) {
      place.textContent = ctx.dualMode ? "兩圖共用選舉與分析範圍" : "";
      votes.textContent = ctx.dualMode ? "移到任一地區，同步查看兩側讀數" : "";
      panes.replaceChildren();
      delete host.dataset.reading;
      previousKey = "";
      return;
    }
    const key = ctx.keyOf(r);
    host.dataset.reading = key === ctx.state.key ? "pin" : "hover";
    place.textContent = ctx.areaName(r, true);
    votes.textContent =
      (key === ctx.state.key ? "固定查看 · " : ctx.records[ctx.state.key]
        ? "游標讀數 · 固定：" + ctx.areaName(ctx.records[ctx.state.key]) + "（移開還原） · " : "游標讀數 · ") +
      "有效票 " +
      ctx.fmt(r.total);
    const candidates = ctx
      .candidateOrder(r)
      .slice(0, 3)
      .map((c) => ({ party: c.party, text: c.name + " " + ctx.pct((c.votes / r.total) * 100) }));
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
    "#map .geo,#map .vote-symbol,#scatter [data-region-key],.bubble-rank-row,#map-notes [data-region-key],.region-row,.district-geo";
  document.addEventListener("pointerover", (event) => {
    if (stationary(event)) return;
    const node = pointTarget(event,event.target.closest?.(selector)),
      key =
        node?.dataset.regionKey || node?.dataset.key || node?.dataset.region;
    if (key) ctx.showLinkedReading(ctx.records?.[key]);
  });
  document.addEventListener("pointerout", (event) => {
    const node = event.target.closest?.(selector);
    if (node && !node.contains(event.relatedTarget) && !event.relatedTarget?.closest?.(selector))
      ctx.showLinkedReading(ctx.records?.[ctx.state.key]);
  });
  ctx.showLinkedReading();
}
