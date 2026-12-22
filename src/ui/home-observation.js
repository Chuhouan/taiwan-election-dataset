import { partyIcon } from "./party-emblems.js";
import { candidatePortrait } from "./candidate-portraits.js";
import { candidateMark } from "./elected-mark.js";
/** National context remains fixed; the result bars follow cursor or pinned geography. */
export function installHomeObservation(ctx) {
  const $ = ctx.$, table = $(".home-results");
  const area = document.createElement("section");
  area.className = "home-observation";
  area.setAttribute("aria-label", "全國與地區結果");
  $(".home-kpis").before(area);
  area.innerHTML = '<header><span id="home-observation-state">全國結果</span><button id="home-observation-reset" hidden type="button">返回全國 ×</button></header>';
  area.querySelector("header").insertAdjacentHTML("beforeend",'<span id="home-reference" hidden>細線為全國</span>');
  const tools = document.createElement("div");
  tools.className = "home-local-tools";
  tools.innerHTML = '<span>點選候選人，查看各地得票率</span>';
  const towns = $("#home-detail-towns");
  tools.append($(".home-detail-actions"), towns);
  area.append(table, tools);
  document.addEventListener("pointerdown", event => {
    if (!towns.contains(event.target)) towns.querySelector("details[open]")?.removeAttribute("open");
  });
  const caption = table.querySelector("caption"), body = table.querySelector("tbody");
  const votes = $("#home-map-votes");
  const mapCaption = votes.previousSibling;
  const reset = document.createElement("button");
  reset.className = "home-reset-layer";
  reset.textContent = "看各地第一名 ×";
  votes.after(reset);
  function changeLayer(name) {
    ctx.state.metric = name ? "share" : "winner";
    if (name) ctx.state.candidate = name;
    ctx.mapEncoding = "area";
    ctx.updateUI();
  }
  reset.onclick = () => changeLayer("");
  const buttons = Array.from(body.rows, (row) => {
    const cell = row.cells[0], name = cell.firstChild.textContent.trim();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "home-choice";
    button.insertAdjacentHTML("afterbegin", candidatePortrait(name, "president_2024") + partyIcon(cell.dataset.party));
    button.append(name);
    button.onclick = () => {
      // The display language may change after hydration. Read the original ballot name.
      const candidate = ctx.national().candidates[row.sectionRowIndex];
      changeLayer(button.getAttribute("aria-pressed") === "true" ? "" : candidate.name);
    };
    cell.firstChild.replaceWith(button);
    return button;
  });
  let signature = "";
  ctx.presentHomeObservation = (row) => {
    if (!ctx.data) return;
    const r = row || ctx.records[ctx.state.key] || ctx.national(), key = ctx.keyOf(r);
    const local = r.county !== "00000", fixed = key === ctx.state.key;
    const layer = ctx.state.metric === "share" ? ctx.state.candidate : "";
    const nextSignature = [key, fixed, ctx.state.key, layer, ctx.state.level].join(":");
    if (signature === nextSignature) return;
    signature = nextSignature;
    tools.firstElementChild.hidden = !!ctx.state.key;
    reset.hidden = !layer;
    votes.hidden = !!layer;
    mapCaption.textContent = layer ? "顏色越深，得票率越高 · " : "顏色代表第一名政黨 · ";
    const level = ctx.state.level === "town" ? "鄉鎮市區" : "縣市";
    $("#home-map-title").textContent = layer ? layer + " · 各" + level + "得票率" : "各" + level + "第一名";
    area.dataset.region = local ? key : "national";
    area.dataset.state = fixed ? "pinned" : local ? "hover" : "national";
    caption.textContent = local ? ctx.areaName(r, true) + "候選人結果" : "全國候選人結果";
    $("#home-observation-state").textContent = (local ? ctx.areaName(r,true) : "全國") + "得票率　 ·　有效票 " + ctx.fmt(r.total);
    ctx.national().candidates.forEach((ref, index) => {
      const c = r.candidates.find((c) => c.name === ref.name), share = c.votes / r.total * 100;
      const row = body.rows[index], bar = row.querySelector(".home-candidate-bar");
      const active = ref.name === layer;
      buttons[index].setAttribute("aria-pressed", String(active));
      buttons[index].innerHTML = candidatePortrait(ref.name, ctx.state.e) + partyIcon(c.party, ctx.state.e) +
        "<span>" + ctx.esc(ref.name) + candidateMark(ctx, r, c) + "</span>";
      buttons[index].title = active ? "切回各地第一名" : "查看" + ref.name + "各地得票率";
      row.style.setProperty("--choice-color", ctx.color(c.party));
      row.style.setProperty("--national", (100*ref.votes/ctx.national().total)+"%");
      bar.style.setProperty("--share", share + "%");
      bar.style.setProperty("--party", ctx.color(c.party));
      row.cells[1].textContent = ctx.pct(share);
      row.cells[2].textContent = ctx.fmt(c.votes) + " 票";
    });
    const note=$("#home-reference");
    note.hidden=!local;
    $(".home-detail-actions").hidden = !ctx.state.key;
    $("#home-detail-towns").hidden = !ctx.state.key;
    $("#home-observation-reset").hidden = !ctx.state.key;
    $("#home-detail-explore").textContent = "進入" + ctx.areaName(ctx.records[ctx.state.key] || r) + "分析 →";
    ctx.setRegionHover(local ? key : "");
  };
  $("#home-observation-reset").onclick = () => $("#home-detail-close").click();
  $("#map").addEventListener("pointerleave", () => ctx.presentHomeObservation());
}
