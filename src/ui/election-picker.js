import { catalogId } from "../core/capabilities.js";
import { locationAliases, placeName } from "../data/election-workbench.js";
import "../styles/election-picker.css";

export function installElectionPicker(ctx, trigger, page) {
  const dialog = document.createElement("dialog");
  dialog.className = "election-picker";
  dialog.setAttribute("aria-labelledby", "election-picker-title");
  dialog.innerHTML = `<header><h2 id="election-picker-title">切換選舉</h2><button class="picker-close" type="button" aria-label="關閉">×</button></header>
    <div class="picker-categories" aria-label="選舉分類"></div><form><label>類型<select name="type"></select></label><label>年份<select name="year"></select></label>
    <label>地區<select name="region"></select></label><label>搜尋<input name="query" type="search" placeholder="選舉名稱或選區"></label></form>
    <output aria-live="polite"></output><div class="picker-results"></div>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const results = dialog.querySelector(".picker-results");
  const output = dialog.querySelector("output");
  const timeline = document.createElement("section");
  timeline.className = "picker-timeline";
  timeline.setAttribute("aria-label","各年收錄筆數");
  const yearsPanel = document.createElement("details");
  yearsPanel.className = "picker-years";
  yearsPanel.innerHTML = "<summary>年度分布</summary>";
  yearsPanel.append(timeline);
  if(innerWidth>=1024) form.after(yearsPanel);
  else form.after(timeline);
  const reset = document.createElement("button");
  reset.type="button";reset.textContent="清除條件";reset.className="picker-clear";
  reset.onclick=()=>timeline.querySelector("[data-clear]")?.click();
  form.append(reset);
  timeline.onclick = event => {
    const item = event.target.closest("button");
    if (!item) return;
    if (item.hasAttribute("data-clear")) {
      for (const input of form.elements) if (input.name) input.value = "";
    } else {
      form.elements.year.value = form.elements.year.value === item.dataset.year ? "" : item.dataset.year;
    }
    yearsPanel.open=false;
    limit = 75;
    render();
    results.scrollTop = 0;
  };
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
    const terms = norm(query.trim()).split(/\s+/).filter(Boolean);
    const universe = list.filter(item=>(!type || item.workbench.type===type) &&
      (!region || item.workbench.areas.some(name=>aliases.includes(name))) &&
      (!terms.length || matches(item, terms)));
    function matches(item, words) {
      const text = norm([item.date, item.workbench.type, item.kind, item.workbench.title,
        item.name, ...item.workbench.areas].join(" "));
      return words.every(word => text.includes(word));
    }
    filtered = universe.filter(item=>item.date.startsWith(year));
    for (const tab of dialog.querySelectorAll("[data-picker-type]"))
      tab.setAttribute("aria-pressed",String(tab.dataset.pickerType===type));

    const counts = new Map();
    for (const entry of universe) {
      const y = entry.date.slice(0,4);
      counts.set(y,1+(counts.get(y)||0));
    }
    const peak = Math.max(1,...counts.values());
    const recorded = [...form.elements.year.options].slice(1).map(o=>o.value).filter(y=>/^\d{4}$/.test(y)).sort();
    const years = recorded.length ? Array.from({length:1+Number(recorded.at(-1))-Number(recorded[0])},(_,i)=>String(Number(recorded[0])+i)) : [];
    timeline.innerHTML = '<header>各年收錄筆數 <button type="button" data-clear>清除條件</button></header><div>' +
      years.map((y,i) => {
        const count = counts.get(y)||0;
        const label = y+" 年 · "+count+" 筆";
        return '<button type="button" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(year===y)+'" data-year="'+y+'" '+
          (!count && year!==y?"disabled":"")+'><i style="height:'+count*100/peak+'%"></i><span>'+
          (i%4===0 && i<years.length-2 || i===years.length-1 ? y:"")+'</span></button>';
      }).join("")+'</div>';
    output.textContent = filtered.length + " / " + list.length + " 項";
    if (!filtered.length) {
      results.textContent = "沒有符合的選舉，請調整條件或清除篩選。";
      return;
    }
    results.innerHTML = filtered.slice(0,limit).map((item,i)=>{
      const id = item.workbench.election || catalogId(item.id);
      const repeated=i>0 && filtered[i-1].date===item.date;
      return `<a class="${repeated?"same-date":"new-date"}" href="${ctx.esc(href(id,region))}" data-picker-id="${ctx.esc(id)}"${ctx.state.e===id ? ' aria-current="true"' : ""}><time>${ctx.esc(item.date)}</time><strong>${ctx.esc(item.workbench.title)}</strong><small>${ctx.esc(item.status)}</small></a>`;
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
        const categories = dialog.querySelector(".picker-categories");
        categories.replaceChildren(...[...form.elements.type.options].map(option => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = option.textContent;
          b.dataset.pickerType = option.value;
          b.onclick = () => {
            form.elements.type.value = option.value;
            limit = 75;
            render();
            results.scrollTop = 0;
          };
          return b;
        }));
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
  form.oninput = () => { limit=75; render(); results.scrollTop = 0; };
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
