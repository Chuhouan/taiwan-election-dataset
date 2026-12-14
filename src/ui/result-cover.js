import { partyIcon } from "./party-emblems.js";

// The cover uses the verified national and whole-county series. Deeper routes
// continue to enter the existing explorer, which owns its own election state.
export function installCover(ctx, desktop) {
  const root = document.getElementById("result-cover");
  if (!root) return;
  const $ = selector => root.querySelector(selector);
  const rounds = JSON.parse($("#cover-rounds").textContent);
  const totals = document.querySelector(".cover-totals");
  const explore = document.querySelector('.atlas-nav a[href$="explore/"]');
  const election = document.getElementById("election");
  const historical = () => desktop.matches && root.dataset.past;
  ctx.coverRecords = () => historical() ? ctx.data[historical()] || {} : null;

  function choose(id) {
    const year = id === "president" ? 2024 : Number(id.match(/^president_(\d{4})$/)?.[1]);
    const round = rounds.find(d => d.year === year);
    if (!round || !desktop.matches) return false;
    document.getElementById("search-results").hidden = true;
    document.getElementById("search").value = "";
    if (id !== "president") root.dataset.past = id;
    else delete root.dataset.past;
    root.dataset.photo = round.photo;
    root.dataset.tone = round.tone;
    $("#cover-election span").textContent = year;
    $("#cover-election").lastChild.textContent = "第 " + round.term + " 任總統選舉";
    $(".cover-name strong").textContent = round.name;
    $(".cover-rate span").textContent = round.rate;
    $(".cover-enter").href = round.href;
    explore.href = historical() ? round.href : "./explore/";
    $(".cover-legend div").innerHTML = round.legend;
    for (const a of root.querySelectorAll("[data-place]")) {
      const code = a.dataset.place, leader = round.leaders[code];
      const label = leader?.[1] || "缺資料";
      a.setAttribute("fill", leader?.[0] || "url(#cover-na)");
      a.setAttribute("href", round.href + "&r=" + code + "%2F000");
      a.setAttribute("aria-label", label);
      a.querySelector("title").textContent = label;
    }
    totals.querySelector("caption").textContent = year+" 總統選舉 · 全國有效票 "+ctx.fmt(round.valid)+" 票";
    totals.querySelector("tbody").innerHTML = round.candidates.map(c =>
      "<tr><td>"+ctx.esc(c.name)+"</td><td>"+partyIcon(c.party)+ctx.esc(c.party)+"</td><td>"+ctx.fmt(c.votes)+"</td><td>"+ctx.pct(100*c.votes/round.valid)+"</td></tr>"
    ).join("");
    if (!historical()) ctx.scheduleCanvasReflow?.();
    return true;
  }
  desktop.addEventListener("change", () => {
    if (!desktop.matches && root.dataset.past) election.value = "president";
    if (desktop.matches && root.dataset.past) choose(election.value);
  });
  return { choose, historical };
}
