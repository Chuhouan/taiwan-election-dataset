import { readRoute } from "../core/product-route.js";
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
  const host = document.createElement("section");
  host.id = "atlas-history-workspace";
  ctx.$(".app-header").after(host);
  ctx.showHistoryPage = dialog => {
    if (dialog.open) return;
    if (!ctx.goToProductMode) { dialog.showModal(); return; }
    host.append(dialog);
    dialog.classList.add("atlas-history-page");
    document.body.classList.add("has-history-workspace");
    document.title = dialog.querySelector("h2").textContent + "｜臺灣選舉觀測";
    window.scrollTo({top:0,behavior:"instant"});
    const scroll = window.scrollY;
    dialog.show();
    if (scroll !== window.scrollY) window.scrollTo({top:scroll,behavior:"instant"});
    dialog.scrollTop = 0;
    // Opening a routed page should not move the explorer's scroll position.
    dialog.setAttribute("tabindex","-1");
    dialog.focus({preventScroll:true});
    ctx.presentAtlasShell?.();
  };
  document.addEventListener("keydown",event=>{
    if (event.key!=="Escape" || event.defaultPrevented || document.querySelector("dialog:modal")) return;
    document.querySelector(".atlas-history-page[open] .return-exploration")?.click();
  });
  ctx.presentHistoryNavigation = (active) => {
    if (active !== "referendum") ctx.$("#referendum-dialog.atlas-history-page[open]")?.close();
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
        ballot.onclick=()=>ctx.openReferendumPage();
        nav.append(ballot);
        const register = document.createElement("a");
        register.className = "history-register";
        register.href = new URL("about/?register=all", document.baseURI);
        register.textContent = "歷屆總目錄";
        nav.append(register);
        const back = document.createElement("button");
        back.className = "return-exploration";
        back.textContent = "← 返回地圖與圖表";
        back.onclick = () => {
          host.querySelector("dialog[open]")?.close();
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
        if(matchMedia("(min-width:1024px)").matches) header.append(nav);
        else header.after(nav);
        dialog.addEventListener("close",()=>{
          if (!host.querySelector("dialog[open]")) {
            document.body.classList.remove("has-history-workspace");
            ctx.presentAtlasShell?.();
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
  ctx.serializeReferendumRoute = p => {
      if (ctx.$("#referendum-dialog.atlas-history-page")?.open || ctx.openingReferendum) {
        const previous = readRoute();
        p.set("referendum", "1");
        for (const key of ["ballot", "rf-view", "rf-metric", "rf-sort", "rf-county"])
          if (previous.has(key)) p.set(key, previous.get(key));
      }
  };
  ctx.restoreReferendumRoute = () => {
    const route = readRoute();
    if (route.has("referendum") || route.has("ballot")) return ctx.openReferendumPage();
    ctx.$("#referendum-dialog.atlas-history-page[open]")?.close();
  };
  ctx.openReferendumPage = async () => {
    try {
      ctx.presentHistoryNavigation("referendum");
      const {openReferendum} = await import("../ui/referendum.js");
      await openReferendum(dialog => {
        ctx.showHistoryPage(dialog);
        dialog.onclose = () => {
          if (!document.querySelector("#atlas-history-workspace dialog[open]")) {
            document.body.classList.remove("has-history-workspace");
            ctx.presentAtlasShell?.();
            ctx.scheduleCanvasReflow?.();
          }
          ctx.updateHash();
        };
      });
      ctx.updateHash();
    } catch { ctx.toast("公投資料載入失敗，請重試"); }
  };
}
