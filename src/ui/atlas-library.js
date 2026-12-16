import "../styles/v6-library.css";

// A sparse calendar of actual datasets. A blank date is not a zero vote.
export function installAtlasLibrary(ctx) {
  const page = ctx.$(".atlas-about");
  if (!page || page.querySelector(".al-catalog")) return;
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
      <p><strong>${groups.length}</strong> 類選舉　<strong>${records.length}</strong> 組資料</p>
      <nav aria-label="本頁索引"><a href="${ctx.esc(location.pathname + location.search)}#al-sources">資料來源 ↓</a><a href="${ctx.esc(location.pathname + location.search)}#al-terms">術語索引 ↓</a></nav>
    </div>
    <div class="al-sheet">
      <div class="al-years"><b>選舉索引</b>${columns}</div>
      ${lanes}
      <div class="al-key"><span>${mark} 開啟該屆版圖</span><span><i></i> 此年無收錄</span><span id="al-preview"></span></div>
    </div>
  </div>`;
  const media = matchMedia("(min-width:1024px)");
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
