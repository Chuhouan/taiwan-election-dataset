import "../styles/v6-history.css";
/** One history workspace, three peer views; exploration state stays underneath. */
export function install(ctx) {
  const entries = [
    ["national", "全國歷屆", "history-dialog", () => ctx.openNationalHistory()],
    [
      "county",
      "縣市比較",
      "county-history-dialog",
      () => {
        const row = ctx.records?.[ctx.state.key];
        if (row && !ctx.isLeg()) ctx.countyHistory.county = row.county;
        ctx.openCountyHistory();
      },
    ],
    ["archive", "原始資料", "archive-dialog", () => ctx.openArchive()],
  ];
  ctx.showHistoryPage = dialog => {
    if(dialog.open)return;
    if (!ctx.goToProductMode) { dialog.showModal(); return; }
    dialog.classList.add("atlas-history-page");
    const scroll = window.scrollY;
    dialog.show();
    if (scroll !== window.scrollY) window.scrollTo({top:scroll,behavior:"instant"});
    dialog.scrollTop = 0;
    // Opening a routed page should not move the explorer's scroll position.
    dialog.setAttribute("tabindex","-1");
    dialog.focus({preventScroll:true});
  };
  document.addEventListener("keydown",event=>{
    if (event.key!=="Escape" || event.defaultPrevented || document.querySelector("dialog:modal")) return;
    document.querySelector(".atlas-history-page[open] .return-exploration")?.click();
  });
  ctx.presentHistoryNavigation = (active) => {
    for (const [name, , id] of entries) {
      const dialog = document.getElementById(id);
      if (!dialog) continue;
      if (name !== active && dialog.open) dialog.close();
      let nav = dialog.querySelector(".history-workspace-nav");
      if (!nav) {
        nav = document.createElement("nav");
        nav.className = "history-workspace-nav";
        nav.setAttribute("aria-label", "歷史分析工作區");
        for (const [key, label, , open] of entries) {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.historyWorkspace = key;
          button.textContent = label;
          button.onclick = open;
          nav.append(button);
        }
        const ballot = document.createElement("button");
        ballot.type="button";
        ballot.className="history-referendum";
        ballot.textContent="公投與複決";
        ballot.onclick=async()=>{try{(await import("../ui/referendum.js")).openReferendum()}catch{ctx.toast("公投資料載入失敗，請重試")}};
        nav.append(ballot);
        const back = document.createElement("button");
        back.className = "return-exploration";
        back.textContent = "← 返回地圖與圖表";
        back.onclick = () => {
          for (const [, , target] of entries)
            document.getElementById(target)?.close();
          ctx.updateHash();
        };
        if (name === "county" || name === "national") {
          const copy = document.createElement("button");
          copy.className = "history-copy";
          copy.type = "button";
          copy.textContent = "複製對比連結";
          let reset;
          copy.onclick = async () => {
            if (name === "county") ctx.countyHistoryStop();
            ctx.updateHash();
            try {
              await navigator.clipboard.writeText(location.href);
              copy.textContent = "已複製連結";
            } catch {
              copy.textContent = "請複製網址列連結";
            }
            clearTimeout(reset);
            reset = setTimeout(() => { copy.textContent = "複製對比連結"; }, 2200);
          };
          nav.append(copy);
        }
        nav.append(back);
        const header=dialog.querySelector("header");
        if(ctx.atlasDesktop?.matches) header.append(nav);
        else header.after(nav);
        dialog.addEventListener("close",()=>{
          if (!document.querySelector(".atlas-history-page[open]")) {
            if(ctx.syncAtlasTitle)ctx.syncAtlasTitle();
            else document.title = ctx.$("#view-title").textContent+"｜臺灣選舉觀測";
            ctx.scheduleCanvasReflow?.();
          }
        });
      }
      if(name===active) document.title=dialog.querySelector("h2").textContent+"｜臺灣選舉觀測";
      for (const button of nav.querySelectorAll("[data-history-workspace]")) {
        const selected = button.dataset.historyWorkspace === active;
        button.classList.toggle("active", selected);
        if (selected) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
    }
  };
}
