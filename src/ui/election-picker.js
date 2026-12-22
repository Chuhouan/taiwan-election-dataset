import { catalogId } from "../core/capabilities.js";
import { locationAliases, placeName } from "../data/election-workbench.js";
import "../styles/election-picker.css";

export function installElectionPicker(ctx, trigger, page) {
  const dialog = document.createElement("dialog");
  dialog.className = "election-picker";
  dialog.setAttribute("aria-labelledby", "election-picker-title");
  dialog.innerHTML = `<header><h2 id="election-picker-title">切換選舉</h2><button class="picker-close" type="button" aria-label="關閉">×</button></header>
    <form><label>類型<select name="type"></select></label><label>年份<select name="year"></select></label>
    <label>地區<select name="region"></select></label><label>搜尋<input name="query" type="search" placeholder="選舉名稱或選區"></label></form>
    <output aria-live="polite"></output><div class="picker-results"></div>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const results = dialog.querySelector(".picker-results");
  const output = dialog.querySelector("output");
  const norm = text => placeName(ctx.normalizeSearchText?.(text) || text).replaceAll("縣","县").replace(/[「」年·]/g,"").toLowerCase();
  const href = (id, region) => {
    const url = new URL("explore/", document.baseURI);
    url.searchParams.set("e",id);
    if (region) url.searchParams.set("election-region",region);
    return url.href;
  };
  let list, limit = 75, filtered = [];
  function populate(name, title, values) {
    form.elements[name].replaceChildren(new Option(title,""),...values.map(v=>new Option(v,v)));
  }
  function render() {
    const {type,year,region,query} = Object.fromEntries(new FormData(form));
    const aliases = locationAliases(region);
    filtered = list.filter(item=>(!type || item.workbench.type===type) && item.date.startsWith(year) &&
      (!region || item.workbench.areas.some(name=>aliases.includes(name))) &&
      norm(query.trim()).split(/\s+/).every(token=>norm(item.date + " " + item.workbench.type+" "+item.kind+" "+item.workbench.title + " " + item.name + " " + item.workbench.areas.join(" ")).includes(token)));
    output.textContent = filtered.length + " 筆";
    results.innerHTML = filtered.slice(0,limit).map(item=>{
      const id = item.workbench.election || catalogId(item.id);
      return `<a href="${ctx.esc(href(id,region))}" data-picker-id="${ctx.esc(id)}"${ctx.state.e===id ? ' aria-current="true"' : ""}><time>${ctx.esc(item.date)}</time><strong>${ctx.esc(item.workbench.title)}</strong><small>${ctx.esc(item.status)}</small></a>`;
    }).join("") + (filtered.length>limit ? '<button type="button" class="picker-more">顯示更多</button>' : "");
  }
  const presets = new URLSearchParams(location.search);
  trigger.onclick = async () => {
    dialog.showModal();
    output.textContent = "載入選舉…";
    try {
      if (!list) {
        list = await ctx.electionIndex();
        populate("type","全部類型",[...new Set(list.map(item=>item.workbench.type))]);
        populate("year","全部年份",[...new Set(list.map(item=>item.date.slice(0,4)))].filter(Boolean));
        populate("region","全部地區",[...new Set(list.flatMap(item=>item.workbench.areas))].sort());
        for (const [name, key] of [["type","type"],["year","year"],["region","county"],["query","election-query"]]) {
          const value = presets.get(key);
          if (value && (name === "query" || [...form.elements[name].options].some(o => o.value === value)))
            form.elements[name].value = value;
        }
      }
      render();
    } catch { output.textContent = "載入失敗，請重新開啟"; }
  };
  if (presets.has("choose-election")) trigger.click();
  form.onsubmit = e => e.preventDefault();
  form.oninput = () => { limit=75; render(); };
  dialog.querySelector(".picker-close").onclick = () => dialog.close();
  results.onclick = event => {
    if (event.target.closest(".picker-more")) { limit+=75; render(); return; }
    const link = event.target.closest("a[data-picker-id]");
    if (!link || page !== "explore" || event.metaKey || event.ctrlKey || event.shiftKey || ctx.resultPage || !ctx.data) return;
    event.preventDefault();
    dialog.close();
    ctx.setElection(link.dataset.pickerId,form.elements.region.value);
  };
}
