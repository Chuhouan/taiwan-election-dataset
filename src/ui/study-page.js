import { describeScope } from "../data/scope.js";

// Only serialize controls owned by the open study. Geography, filters and
// camera are part of the underlying map route and survive a return visit.
const fields = {
  contribution: ["contribution-a","contribution-b","contribution-view"],
  outliers: ["outlier-metric","outlier-candidate","outlier-method"],
  spatial: ["spatial-candidate","spatial-weights","spatial-threshold","spatial-focus",
    "local-correction","local-permutations","local-seed","spatial-view"],
};

export function installStudyPages(ctx) {
  const $ = ctx.$;
  let pending, frame;
  const read = (key) => {
    if (key === "spatial-focus") return ctx.spatialFocus;
    if (key === "spatial-view") return $("#local-spatial-panel").hidden ? "global" : "local";
    return $("#"+key).value;
  };
  function apply(name) {
    if (!pending || pending.get("study") !== name) return;
    for (const key of fields[name]) {
      const raw = pending.get(key);
      if (!raw || key === "spatial-view") continue;
      if (key === "spatial-focus") {
        if (ctx.spatialScope.some(r=>ctx.keyOf(r)===raw)) ctx.spatialFocus=raw;
        continue;
      }
      const input=$("#"+key);
      if (input.options ? [...input.options].some(o=>o.value===raw && !o.disabled)
        : Number.isInteger(+raw) && +raw >= +input.min && +raw <= +input.max)
        input.value=raw;
    }
    if (name === "spatial") ctx.setSpatialView(pending.get("spatial-view")==="local");
    pending = null;
  }

  function prepare(dialog,name) {
    dialog.classList.add("atlas-study-page");
    const header=dialog.querySelector("header,.dialog-header");
    const close=$("#"+name+"-close");
    const copy=document.createElement("button");
    copy.type="button";
    copy.className="study-copy";
    copy.textContent="複製分析連結";
    copy.onclick=async()=>{
      ctx.updateHash();
      try {
        await navigator.clipboard.writeText(location.href);
        copy.textContent="已複製連結";
        setTimeout(()=>copy.textContent="複製分析連結",1800);
      } catch { copy.textContent="請複製網址列連結"; }
    };
    close.textContent="← 返回地圖與圖表";
    close.setAttribute("aria-label","返回地圖與圖表");
    close.classList.add("study-return");
    header.classList.add("study-header");
    const heading=header.querySelector("h2");
    if (heading.parentElement === header) {
      const holder=document.createElement("div");
      header.prepend(holder);
      holder.append(heading);
    }
    const kicker=document.createElement("small");
    kicker.className="study-scope";
    heading.before(kicker);
    header.append(copy,close);
    dialog.addEventListener("change",()=>ctx.updateHash());
    dialog.addEventListener("click",event=>{
      if (event.target.closest("button,[role=button]")) ctx.updateHash();
    });
    dialog.addEventListener("close",()=>{
      if(dialog.open)return;
      const current=$(".atlas-study-page[open] h2") || $(".atlas-history-page[open] h2") || $("#view-title");
      document.title=current.textContent+"｜臺灣選舉觀測";
      ctx.updateHash();
    });
    dialog.addEventListener("keydown",event=>{
      if (event.key==="Escape" && !event.defaultPrevented) close.click();
    });
  }

  ctx.showStudyPage=(name)=>{
    const dialog=$("#"+name+"-dialog");
    if (!dialog.classList.contains("atlas-study-page")) prepare(dialog,name);
    const scope=describeScope(ctx), cfg=ctx.CFG[ctx.state.e];
    const pin=ctx.records[ctx.state.key];
    const origin=pin && ctx.valid(pin)?"　／　來自 "+ctx.areaName(pin,true):"";
    const unit=scope.unit==="席次" ? ctx.scoped().length+" 個區域選區" : scope.count+" 個"+scope.unit;
    dialog.querySelector(".study-scope").textContent=cfg.year+" "+cfg.title+"　／　"+
      (name==="scale" ? "依所選縣市完整結果比較，未套用地圖篩選" :
      scope.area+" · "+scope.kind+"　"+(name==="spatial"?ctx.spatialScope.length+" 個鄉鎮市區":unit)) + origin;
    if (!dialog.open) {
      dialog.show();
      dialog.scrollTop=0;
    }
    apply(name);
    document.title=dialog.querySelector("h2").textContent+"｜臺灣選舉觀測";
    ctx.updateHash();
  };

  ctx.parseStudyRoute=p=>{
    cancelAnimationFrame(frame);
    const name=p.get("study");
    const allowed=Object.hasOwn(fields,name) && (name==="outliers" || ctx.state.e==="president")
      && !["history-region","national-history","archive","scale-county","village-county","seat-analysis","parliament-history"].some(k=>p.has(k));
    pending=allowed ? new URLSearchParams(p) : null;
    for(const study of Object.keys(fields)) {
      const dialog=$("#"+study+"-dialog");
      if (dialog?.open && (!allowed || study!==name)) dialog.close();
    }
    if (allowed) frame=requestAnimationFrame(()=>{
      const opener=$("#"+name+"-open");
      if (!opener?.disabled && opener?.onclick) opener.onclick();
      else { pending=null; ctx.updateHash(); }
    });
  };
  ctx.serializeStudyRoute=p=>{
    const name=pending?.get("study") || Object.keys(fields).find(n=>$("#"+n+"-dialog")?.open);
    if (!name) return;
    p.set("study",name);
    for(const key of fields[name]) {
      const value=pending ? pending.get(key) : read(key);
      if (value) p.set(key,value);
    }
  };
}
