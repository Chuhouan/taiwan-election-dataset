/** National context remains fixed; the result bars follow cursor or pinned geography. */
export function installHomeObservation(ctx) {
  const $ = ctx.$, table = $(".home-results");
  const area = document.createElement("section");
  area.className = "home-observation";
  area.setAttribute("aria-label", "全國與地區結果");
  $(".home-kpis").before(area);
  area.innerHTML = '<header><span id="home-observation-state">全國結果</span><button id="home-observation-reset" hidden type="button">返回全國 ×</button></header>';
  area.querySelector("header").insertAdjacentHTML("beforeend",'<span id="home-reference" hidden>細線為全國</span>');
  area.append(table, $(".home-detail-actions"), $("#home-detail-towns"));
  const caption = table.querySelector("caption"), body = table.querySelector("tbody");
  let signature = "";
  ctx.presentHomeObservation = (row) => {
    if (!ctx.data) return;
    const r = row || ctx.records[ctx.state.key] || ctx.national(), key = ctx.keyOf(r);
    const local = r.county !== "00000", fixed = key === ctx.state.key;
    const nextSignature = key + ":" + fixed;
    if (signature === nextSignature) return;
    signature = nextSignature;
    area.dataset.region = local ? key : "national";
    area.dataset.state = fixed ? "pinned" : local ? "hover" : "national";
    caption.textContent = local ? ctx.areaName(r, true) + "候選人結果" : "全國候選人結果";
    $("#home-observation-state").textContent = (local ? ctx.areaName(r,true) : "全國") + "得票率　 ·　有效票 " + ctx.fmt(r.total);
    ctx.national().candidates.forEach((ref, index) => {
      const c = r.candidates.find((c) => c.name === ref.name), share = c.votes / r.total * 100;
      const row = body.rows[index], bar = row.querySelector(".home-candidate-bar");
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
