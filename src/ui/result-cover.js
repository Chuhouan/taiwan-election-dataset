import { installGaze } from "./cover-gaze.js";

function installDepth(root, desktop) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const gaze = installGaze(root,desktop,reduced);
  const layers = [
    [".cover-building", -14, 220],
    [".cover-person", 21, 130],
  ].map(([selector, distance, inertia]) => ({
    el:root.querySelector(selector), distance, inertia, x:0, y:0,
  }));
  let x=0, y=0, frame=0, previous=0;
  function render(time) {
    const dt = previous ? Math.min(time-previous,64) : 16;
    previous=time;
    let moving=false;
    for (const layer of layers) {
      const dx=x*layer.distance-layer.x, dy=y*layer.distance*.58-layer.y;
      const settle=Math.abs(dx)+Math.abs(dy)<.04;
      const factor=settle ? 1 : 1-Math.exp(-dt/layer.inertia);
      layer.x+=dx*factor;
      layer.y+=dy*factor;
      const position=layer.x.toFixed(2)+"px "+layer.y.toFixed(2)+"px";
      if (layer.el.style.translate !== position) layer.el.style.translate=position;
      if (!settle) moving=true;
    }
    const gazeMoving = gaze.step(dt);
    frame=moving || gazeMoving ? requestAnimationFrame(render) : 0;
    if (!frame) previous=0;
  }
  function schedule() {
    if (!frame) frame=requestAnimationFrame(render);
  }
  function center() {
    gaze.release();
    x=y=0;
    if (reduced.matches || !desktop.matches) {
      cancelAnimationFrame(frame);
      previous=frame=0;
      for (const layer of layers) {
        layer.el.style.removeProperty("translate");
        layer.x=layer.y=0;
      }
    } else schedule();
  }
  root.addEventListener("pointermove",event=>{
    if (!desktop.matches || reduced.matches || event.pointerType==="touch") return;
    gaze.aim(event);
    const box=root.getBoundingClientRect();
    x=2*(event.clientX-box.left)/box.width-1;
    y=2*(event.clientY-box.top)/box.height-1;
    schedule();
  },{passive:true});
  root.addEventListener("pointerleave",center);
  root.addEventListener("pointercancel",center);
  window.addEventListener("blur",center);
  reduced.addEventListener("change",center);
  desktop.addEventListener("change",center);
  return gaze;
}

// The cover uses the verified national and whole-county series. Deeper routes
// continue to enter the existing explorer, which owns its own election state.
export function installCover(ctx, desktop) {
  const root = document.getElementById("result-cover");
  if (!root || !document.documentElement.dataset.cover) return;
  const gaze = installDepth(root, desktop);
  const loadIndex = () => {
    if (desktop.matches && !$("#cover-index nav"))
      import("./atlas-library.js").then(m=>m.installAtlasLibrary(ctx));
  };
  const credit = document.querySelector(".cover-credit");
  document.addEventListener("pointerdown",event=>{
    if (credit.open && !credit.contains(event.target)) credit.open=false;
  });
  document.addEventListener("keydown",event=>{
    if (event.key==="Escape") credit.open=false;
  });
  const $ = selector => root.querySelector(selector);
  loadIndex();
  desktop.addEventListener("change",loadIndex);
  const rounds = JSON.parse($("#cover-rounds").textContent);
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
    gaze.reset();
    root.dataset.photo = round.photo;
    root.dataset.tone = round.tone;
    $("#cover-election span").textContent = year;
    $("#cover-election").lastChild.textContent = __ATLAS_MAINLAND__ ? "年台灣地區領導人選舉" : "第 " + round.term + " 任總統選舉";
    $(".cover-name strong").textContent = round.name;
    $(".cover-rate span").textContent = round.rate;
    $(".cover-enter").href = round.href;
    const compare = document.querySelector('[data-workspace="compare"]');
    if (compare) compare.href = "./explore/?view=compare&l=county&e=" + encodeURIComponent(id);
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
    $(".cover-results").innerHTML = round.results;
    $(".cover-results").scrollTop=0;
    return true;
  }
  desktop.addEventListener("change", () => {
    if (!desktop.matches && root.dataset.past) {
      election.value = "president";
      explore.href = "./explore/";
    }
    if (desktop.matches && root.dataset.past) choose(election.value);
  });
  return { choose, historical };
}
