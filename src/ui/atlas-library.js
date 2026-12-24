import "../styles/v6-library.css";
import { pollID, pollURL } from "./election-entry.js";

// A sparse calendar of actual datasets. A blank date is not a zero vote.
export function installAtlasLibrary(ctx) {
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
      "explore/?e=" + encodeURIComponent(id) + (id.startsWith("partylist_") ? "" : "&chart=map&l=county"),
      document.baseURI,
    ).href;
  const mark =
    '<svg width="25" height="25" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><circle cx="16" cy="16" r="13.7"/><path d="M16 2.3v27.4M16 16L6.4 25.6"/></svg>';
  const ballots = '<a href="./explore/?referendum=1" data-referendum>公投與複決 ↗</a>';

  const host = ctx.$("#cover-index");
  if (!host || host.querySelector("table")) return;
  const titles = __ATLAS_MAINLAND__
    ? ["地區領導人", "政黨票", "區域民意代表", "縣市長"]
    : ["總統副總統", "立委政黨票", "區域立委", "縣市長"];
    host.innerHTML = `<header><strong>選舉索引</strong><nav><a data-all-polls href="./explore/?choose-election=1">全部投票 ↗</a>${ballots}</nav></header>
      <div class="cover-index-scroll" tabindex="0" role="region" aria-label="選舉索引，可上下捲動"><table aria-label="常用選舉捷徑"><thead>
      <tr><th scope="col">選舉</th>${years.map(y=>`<th scope="col"><span>${y}</span></th>`).join("")}</tr>
      </thead><tbody>${groups.map((group,i)=>`<tr><th scope="row">${titles[i]}</th>${years.map(y=>{
        const entry=group.find(([, c])=>c.year===y);
        if (!entry) return '<td class="cover-index-empty"><span aria-hidden="true">·</span></td>';
        const [id,c]=entry;
        const action=c.pres ? "切換封面年份" : "開啟該屆結果";
        return `<td><a data-id="${id}" href="${url(id)}" title="${y} ${titles[i]} · ${action}" aria-label="${y} ${titles[i]} · ${action}">${c.pres ? mark : '<svg class="index-open" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M4 12l8-8M4 4h8v8" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>'}</a></td>`;
      }).join("")}</tr>`).join("")}</tbody></table><div class="cover-index-list" aria-label="全部收錄選舉"></div></div>`;
    const list = host.querySelector(".cover-index-list");
    ctx.electionIndex().then(index => {
      host.querySelector("[data-all-polls]").textContent = "全部 " + index.length + " 項 ↗";
      list.innerHTML = index.map(entry => {
        const id = pollID(entry);
        return '<a data-index-id="' + ctx.esc(id) + '" href="' + ctx.esc(pollURL(entry)) + '">' +
          '<time datetime="' + ctx.esc(entry.date) + '">' + ctx.esc(entry.date) + '</time>' +
          '<span>' + ctx.esc(entry.workbench.title) + '</span></a>';
      }).join("");
    }).catch(() => {
      list.textContent = "選舉目錄未能載入，請重新整理。";
    });
    host.querySelector("[data-all-polls]").onclick=event=>{
      if(event.ctrlKey || event.metaKey || !ctx.$(".election-picker"))return;
      event.preventDefault();ctx.$(".election-lookup").click();
    };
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
}
