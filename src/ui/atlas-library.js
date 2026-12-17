import "../styles/v6-library.css";

// A sparse calendar of actual datasets. A blank date is not a zero vote.
export function installAtlasLibrary(ctx) {
  const page = ctx.$(".atlas-about");
  if (page?.querySelector(".al-catalog")) return;
  const groups = ["president", "partylist", "legislator", "mayor"]
    .map((type) =>
      Object.entries(ctx.CFG).filter(([id]) => id.split("_")[0] === type),
    )
    .filter((g) => g.length);
  const records = groups.flat();
  const years = [...new Set(records.map(([, c]) => c.year))].sort(
    (a, b) => a - b,
  );
  const url = (id) =>
    new URL(
      "explore/?e=" + encodeURIComponent(id) + "&chart=map&l=county",
      document.baseURI,
    ).href;
  const mark =
    '<svg width="25" height="25" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><circle cx="16" cy="16" r="13.7"/><path d="M16 2.3v27.4M16 16L6.4 25.6"/></svg>';
  const archive = '<a href="./explore/?mode=history&amp;archive=all&amp;archive-year=all">歷史資料室 ↗</a>';
  const register = '<a class="er-open" href="./about/?register=all">歷屆總目錄 ↗</a>';
  const ballots = '<button type="button" data-referendum>公投與複決 ↗</button>';
  const bindBallots = el => {
    el.querySelector("[data-referendum]").onclick = async () => {
      try { (await import("./referendum.js")).openReferendum(); }
      catch { ctx.toast("公投資料載入失敗，請重試"); }
    };
  };
  if (!page) {
    const host=ctx.$("#cover-index");
    if(!host)return;
    const names=__ATLAS_MAINLAND__ ? ["地區領導人","政黨票","區域民意代表","縣市長"] : ["總統","政黨票","區域立委","縣市長"];
    const more = (office, label) => '<a class="cover-archive" href="./explore/?mode=history&amp;archive=all&amp;archive-year=all&amp;archive-office=' + encodeURIComponent(office) + '">' + label + ' ↗</a>';
    const extra = ["", "", more("立法委員（區域）","歷屆原表")+more("立法委員（區域）補選","補選"), more("縣市長","歷屆原表")];
    host.innerHTML = `<header><strong>選舉索引</strong>${ballots}${register}</header>
      ${groups.map((g,i)=>`<div><span>${names[i]}</span><nav aria-label="${names[i]}">${g.sort((a,b)=>b[1].year-a[1].year).map(([id,c])=>
        `<a data-id="${id}" href="${url(id)}" aria-label="${c.year} ${names[i]} · ${c.pres?"切換首頁":"開啟地圖"}">${c.year}</a>`).join("")}${extra[i]}</nav></div>`).join("")}`;
    for(const a of host.querySelectorAll("a[data-id]")) a.title = ctx.CFG[a.dataset.id].pres ? "切換封面年份" : "進入該屆版圖";
    const election=ctx.$("#election");
    const current=()=>host.querySelectorAll("a[data-id]").forEach(a=>{
      if(a.dataset.id===election.value)a.setAttribute("aria-current","true");
      else a.removeAttribute("aria-current");
    });
    host.onclick=ev=>{
      const a=ev.target.closest("a[data-id]");
      if (!a || !ctx.CFG[a.dataset.id].pres || ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey) return;
      ev.preventDefault();
      election.value=a.dataset.id;
      election.dispatchEvent(new Event("change",{bubbles:true}));
    };
    current();
    election.addEventListener("change",current);
    bindBallots(host);
    return;
  }
  const heading = page.querySelector("h1"),
    home = heading.parentElement,
    after = heading.nextElementSibling;
  const catalog = document.createElement("div");
  catalog.className = "al-catalog";
  const columns = years
    .map((y, i) => '<span data-yr="' + i + '">' + y + "</span>")
    .join("");
  const lanes = groups
    .map((g) => {
      const title = ctx.esc(g[0][1].title);
      return (
        '<div class="al-rail"><b>' +
        title +
        "</b>" +
        years
          .map((yr, i) => {
            const entry = g.find(([, c]) => c.year === yr);
            if (!entry)
              return (
                '<span aria-hidden="true" class="al-miss" data-yr="' +
                i +
                '"></span>'
              );
            const [id, c] = entry;
            return (
              '<a aria-label="' +
              c.year +
              " " +
              title +
              ' · 開啟地圖" data-yr="' +
              i +
              '" data-id="' +
              id +
              '" href="' +
              url(id) +
              '">' +
              mark +
              "</a>"
            );
          })
          .join("") +
        "</div>"
      );
    })
    .join("");
  catalog.style.setProperty("--al-years", years.length);
  catalog.innerHTML = `
  <div class="al-shelf">
    <div class="al-mast">
      <div class="al-bound"><span>${years[0]}</span><i></i><span>${years.at(-1)}</span></div>
      <p><strong>${groups.length}</strong> 類選舉　<strong>${records.length}</strong> 組版圖</p><small>總目錄按場次收錄，自 1987 年起。資料室按原始檔案分組。</small>
      <nav class="al-more">${register}${ballots}${archive}</nav><nav aria-label="本頁索引"><a href="${ctx.esc(location.pathname + location.search)}#al-sources">資料來源 ↓</a><a href="${ctx.esc(location.pathname + location.search)}#al-terms">術語索引 ↓</a></nav>
    </div>
    <div class="al-sheet">
      <div class="al-years"><b>版圖收錄範圍</b>${columns}</div>
      ${lanes}
      <div class="al-key"><span>${mark} 開啟該屆版圖</span><span><i></i> 此年無版圖</span><span id="al-preview"></span></div>
    </div>
  </div>`;
  bindBallots(catalog);
  if (matchMedia("(min-width:1024px)").matches && new URL(location.href).searchParams.has("ballot"))
    catalog.querySelector("[data-referendum]").click();
  const media = matchMedia("(min-width:1024px)");
  if (media.matches && new URLSearchParams(location.search).has("register"))
    import("./register.js").then(m => m.openRegister(ctx)).catch(() => ctx.toast("目錄載入失敗，請重試"));
  const sources = home.querySelector("section"),
    terms = page.querySelector(".reference-index");
  const mount = () => {
    if (media.matches) {
      page.prepend(catalog);
      catalog.querySelector(".al-mast").prepend(heading);
      sources.id = "al-sources";
      terms.id = "al-terms";
    } else if (catalog.isConnected) {
      home.insertBefore(heading, after);
      catalog.remove();
      sources.removeAttribute("id");
      terms.removeAttribute("id");
    }
  };
  mount();
  media.addEventListener("change", mount);
  let previous;
  function highlight(target) {
    const next = target?.closest("a[data-id]");
    if (next === previous) return;
    previous = next;
    for (const item of catalog.querySelectorAll("[data-yr]"))
      item.classList.toggle(
        "is-year",
        !!next && item.dataset.yr === next.dataset.yr,
      );
    const cfg = ctx.CFG[next?.dataset.id];
    catalog.querySelector("#al-preview").textContent = cfg
      ? cfg.year + " · " + cfg.title + "　↗"
      : "";
  }
  const calendar = catalog.querySelector(".al-sheet");
  calendar.onpointerover = (ev) => highlight(ev.target);
  calendar.onpointerleave = () => highlight(null);
  calendar.onfocusin = (ev) => highlight(ev.target);
  calendar.onfocusout = () => highlight(null);
}
