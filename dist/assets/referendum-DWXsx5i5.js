const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./referendum-map-CbA8za0M.js","./vendor-d3-Bv8xDUd9.js"])))=>i.map(i=>d[i]);
import{_ as Q}from"./preload-helper-PPVm8Dsz.js";const O={general:"全臺公投",amendment:"修憲複決",local:"地方公投"},$=e=>e.toLocaleString("en-US"),h=e=>(e*100).toFixed(2)+"%",L=e=>e.yes+e.no,T=e=>e.yes/L(e),B=e=>e.invalid==null?e.turnout/100:(L(e)+e.invalid)/e.eligible,z=e=>e.yes/e.eligible,V={agree:T,turnout:B,electorate:z},w=e=>e.date.slice(0,4),D=e=>e.kind==="local"?e.area:O[e.kind],b=e=>String(e).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),R=(e,n)=>/^https:\/\/web\.cec\.gov\.tw\//.test(e)?`<a href="${b(e)}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`:"";function X(e){return e.kind==="local"?"地方公投按各案公告記載結果。":e.kind==="amendment"?"同意票須超過選舉人總數的 50%。":e.number<=6?"投票率須達 50%，且同意票須超過有效票的一半。":"同意票須多於不同意票，且至少占投票權人數的 25%。"}function Y(e){const n=e.total,r=L(n),g=e.kind==="amendment"?"選舉人":"投票權人";return`<div class="rf-context">
      <span>${b(e.date.replaceAll("-"," / "))}</span>　${D(e)} · 第 ${e.number} 案
      <strong>${e.passed?"通過":"未通過"}</strong>
    </div>
    <h3>${b(e.title)}</h3>
    <div class="rf-ballots">
      <div><span>同意</span><b>${h(T(n))}</b><span>${$(n.yes)} 票</span></div>
      <span>有效票 ${$(r)}</span>
      <div><span>${$(n.no)} 票</span><b>${h(1-T(n))}</b><span>不同意</span></div>
    </div>
    <div class="rf-scale" aria-hidden="true"><i style="width:${100*T(n)}%"></i></div>
    <div class="rf-stats">
      <span>投票率 <b>${h(B(n))}</b></span>
      <span>同意票占${g} <b>${h(z(n))}</b></span>
      <span>${g} <b>${$(n.eligible)}</b> 人</span>
      <span>無效票 <b>${n.invalid==null?"未列":$(n.invalid)}</b></span>
    </div>
    <p class="rf-note">${X(e)}${n.invalid==null?" 此表僅列投票率，未推算無效票。":""}</p>`}function ee(e){return`<div class="rf-foot">
      <span>案名為議題簡稱 · ${e.source?"原始計票表":"公告彙整"} · ${e.kind==="local"?"地方":"全臺"}結果</span>
      ${R(e.report,"中選會結果表")}
      ${e.regionReport?R(e.regionReport,e.regionReport.endsWith(".zip")?"縣市明細 ZIP":"縣市明細"):""}
      <button type="button" data-rf-method>來源與分母</button>
    </div>`}function te(e){return`<h4>統計口徑</h4>
    <p>同意率與不同意率以有效票為分母。投票率以投票數（含無效票）除以投票權人數，複決採選舉人數。同意票占全體的比例包含未投票者在內。各地結果只描述當地票數，不另判定通過。</p>
    <p>依投票當年行政區和原表列名呈現，未作跨年地理對應。地方公投僅收錄原表與可核對的彙整表，未收錄不代表未舉行。</p>
    <h4>${e.source?"原始檔案 · SHA-256":"彙整資料"}</h4>
    ${e.source?`<p translate="no">${b(e.source)}</p>${Object.entries(e.sha256).map(([n,r])=>`<p class="rf-hash">${b(n)} <code>${b(r)}</code></p>`).join("")}`:"<p>本案採用中選會公開結果表，僅列出已核對的地區層級。</p>"}
    <p>${R(e.report,"投票結果表")}　${e.regionReport?R(e.regionReport,"地區原表"):""}</p>`}function ne(e,n){const r=t=>e.querySelector(t),g=t=>t.kind==="local"?"local-"+w(t)+"-"+t.area+"-"+t.number:t.kind+"-"+t.number,f=new URL(location.href).searchParams,x=f.get("ballot");let u=x?n.findIndex(t=>g(t)===x):n.findIndex(t=>t.kind==="general"&&t.number===17),c=null,q=f.get("rf-view")==="map",d=Object.hasOwn(V,f.get("rf-metric"))?f.get("rf-metric"):"agree",y=["asc","source"].includes(f.get("rf-sort"))?f.get("rf-sort"):"desc";const U=r("#rf-link"),H=r("#rf-message");let P;U.onclick=async()=>{const t=n[u];if(!t)return;const i=new URL("about/",document.baseURI),o=i.searchParams;o.set("ballot",g(t)),q&&t.regions.length===22&&o.set("rf-view","map"),c!==null&&o.set("rf-county",t.regions[c].name),d!=="agree"&&o.set("rf-metric",d),y!=="desc"&&o.set("rf-sort",y);try{await navigator.clipboard.writeText(i.href),H.textContent="已複製",clearTimeout(P),P=setTimeout(()=>H.textContent="",2200)}catch{window.prompt("複製本案連結",i.href)}};const F=[...new Set(n.map(w))];r(".rf-body").innerHTML=`
    <div class="rf-list">
      <div class="rf-filters">
        <select aria-label="公投年份" id="rf-year"><option value="">全部年份</option>${F.map(t=>`<option value="${t}">${t} 年</option>`).join("")}</select>
        <select aria-label="投票類別" id="rf-kind"><option value="">全部類別</option>${Object.entries(O).map(([t,i])=>`<option value="${t}">${i}</option>`).join("")}</select>
      </div>
      <div class="rf-results" aria-label="查閱各案"></div>
    </div>
    <section class="rf-sheet" aria-label="投票結果">
      <div class="rf-summary"></div>
      <div class="rf-regions"></div>
      <div class="rf-source"></div>
    </section>`;const S=r("#rf-year"),j=r("#rf-kind"),M=r(".rf-results"),C=(t=!1)=>{const i=n.map((s,l)=>({d:s,i:l})).filter(({d:s})=>(!S.value||S.value===w(s))&&(!j.value||j.value===s.kind));!t&&!i.some(({i:s})=>s===u)&&(u=i[0]?.i??-1);let o="";M.innerHTML=i.map(({d:s,i:l})=>{const m=o===w(s)?"":`<h3>${w(s)}</h3>`;return o=w(s),`${m}<button type="button" data-rf-id="${l}" aria-pressed="${l===u}">
        <span>${s.kind==="general"?"第 "+s.number+" 案":D(s)}</span>
        <strong>${b(s.title)}</strong>
        <span class="rf-mini" title="同意票占有效票 ${h(T(s.total))}" aria-hidden="true"><i style="width:${100*T(s.total)}%"></i></span></button>`}).join("")||'<p>該年份未收錄此類投票</p><button type="button" data-rf-reset>顯示全部</button>',M.scrollTop=0;const p=M.querySelector("[aria-pressed=true]");if(p&&p.scrollIntoView({block:"nearest"}),c=null,t&&x&&u>=0){const s=n[u].regions.findIndex(l=>l.children&&l.name===f.get("rf-county"));s>=0&&(c=s)}I()};function I(){const t=n[u],i=r(".rf-summary"),o=r(".rf-source"),p=r(".rf-regions");if(U.hidden=!t,H.textContent="",!t){i.innerHTML=M.querySelector("[data-rf-id]")?"<h3>未收錄此案，請從左側選擇投票案</h3>":"<h3>無符合條件的投票案</h3>",o.replaceChildren(),p.replaceChildren();return}if(i.innerHTML=Y(t),o.innerHTML=ee(t),!t.regions.length){p.innerHTML='<p class="rf-note">本案目前只收錄整體結果，尚無分區明細。</p>';return}const s=t.kind==="local"?"行政區":c===null?"縣市":"鄉鎮市區",l=c===null?t.regions:t.regions[c].children,m=V[d],N=c===null&&t.kind!=="local"&&l.length===22,A=N&&q,_=m(t.total),W=t.area,Z=l.map((a,v)=>({v:a,i:v})).sort(({v:a},{v})=>y==="source"?0:(m(a)-m(v))*(y==="asc"?1:-1)),E=d==="turnout"?["投票數",t.kind==="amendment"?"選舉人":"投票權人","無效票"]:["同意票","不同意票",d==="agree"?"有效票":t.kind==="amendment"?"選舉人":"投票權人"],G=d==="electorate"?"同意占比":d==="turnout"?"投票率":"同意率";if(p.innerHTML=`<div class="rf-tools">
      ${c===null?"":`<button type="button" data-rf-back>← 縣市</button><b>${b(t.regions[c].name)}</b>`}
      <b>${l.length} ${s}</b>
      ${N?`<div class="rf-switch" role="group" aria-label="縣市檢視">
        <button type="button" data-rf-view="table" aria-pressed="${!A}">列表</button>
        <button type="button" data-rf-view="map" aria-pressed="${A}">地圖</button>
      </div>`:""}
      ${l[0].children?"<span>選縣市查看鄉鎮市區</span>":l.length===25?"<span>依投票當年區劃</span>":""}
      <select aria-label="地區比較指標" id="rf-metric">
        <option value="agree">同意票占有效票</option>
        <option value="turnout">投票率</option>
        <option value="electorate">同意票占${t.kind==="amendment"?"選舉人":"投票權人"}</option>
      </select>
      <select aria-label="地區排序" id="rf-sort"><option value="desc">由高到低</option><option value="asc">由低到高</option><option value="source">原表順序</option></select>
    </div>
    <div class="rf-columns">
      <span>${s}${l[0].children?" ›":""}</span>
      <span><i></i>${W} ${h(_)}</span>
      <span>${G}</span>${E.map(a=>`<span>${a}</span>`).join("")}
    </div>
    <div class="rf-scroll" style="--rf-reference:${100*_}%">
      ${Z.map(({v:a,i:v})=>{const k=a.children?"button":"div",J=d==="turnout"?[L(a)+a.invalid,a.eligible,a.invalid]:[a.yes,a.no,d==="agree"?L(a):a.eligible];return`<${k} class="rf-row" data-rf-position="${v}"${a.children?` type="button" data-rf-county="${v}"`:""}>
          <span>${b(a.name)}${a.children?" ›":""}</span>
          <span class="rf-track" aria-hidden="true"><i style="width:${100*m(a)}%"></i></span>
          <b>${h(m(a))}</b>${J.map(K=>`<span>${$(K)}</span>`).join("")}
        </${k}>`}).join("")}
    </div>`,r("#rf-metric").value=d,r("#rf-sort").value=y,A){const a=document.createElement("div");a.className="rf-plane",a.innerHTML='<div class="rf-map"><span role="status">載入縣市界…</span></div><div class="rf-linked"><div class="rf-inspect"></div></div>',a.lastChild.append(r(".rf-columns"),r(".rf-scroll")),p.append(a);const v={rows:l,field:m,metric:d,baseline:_,pct:h,count:$,num:L,label:r("#rf-metric").selectedOptions[0].textContent,denominator:d==="turnout"?E[1]:E[2]};Q(async()=>{const{draw:k}=await import("./referendum-map-CbA8za0M.js");return{draw:k}},__vite__mapDeps([0,1]),import.meta.url).then(({draw:k})=>k(a,v)).catch(()=>{a.querySelector(".rf-map").textContent="縣市界無法對應，請切回列表。"})}}e.addEventListener("change",t=>{if(t.target===S||t.target===j)return C();if(t.target.id==="rf-metric")d=t.target.value;else if(t.target.id==="rf-sort")y=t.target.value;else return;I(),r("#"+t.target.id)?.focus({preventScroll:!0})}),e.addEventListener("click",t=>{const i=t.target.closest("button");if(!i)return;const o=i.dataset;if("rfReset"in o){S.value=j.value="",C();return}if("rfId"in o)M.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed","false"),i.setAttribute("aria-pressed","true"),u=Number(o.rfId),c=null;else if("rfView"in o)q=o.rfView==="map";else if("rfCounty"in o)c=Number(o.rfCounty);else if("rfBack"in o)c=null;else if("rfMethod"in o){const p=r(".rf-method");p.querySelector(".rf-method-text").innerHTML=te(n[u]),p.showModal();return}else return;I()}),C(!0)}function ae(){let e=document.getElementById("referendum-dialog");if(e){e.open||e.showModal();return}e=document.createElement("dialog"),e.id="referendum-dialog",e.setAttribute("aria-labelledby","rf-heading"),e.innerHTML=`<div class="rf-head">
    <h2 id="rf-heading">公投與複決</h2>
    <span id="rf-coverage"></span>
    <span id="rf-message" role="status"></span><button type="button" id="rf-link" hidden>複製本案連結</button>
    <form method="dialog"><button type="submit" aria-label="關閉公投與複決">關閉 ×</button></form>
    </div>
    <div class="rf-body"><p role="status">讀取投票結果…</p></div>
    <dialog class="rf-method" aria-label="來源與分母"><form method="dialog"><button type="submit">關閉 ×</button></form><div class="rf-method-text"></div></dialog>`,document.body.append(e),e.showModal();const n=async()=>{try{const r=await fetch(new URL("referendum.json",document.baseURI));if(!r.ok)throw Error(r.status);const g=await r.json();e.querySelector("#rf-coverage").textContent=Object.entries(O).map(([f,x])=>x+" "+g.filter(u=>u.kind===f).length+" 案").join("　"),ne(e,g)}catch{const r=e.querySelector(".rf-body");r.innerHTML='<p role="alert">投票資料未能載入。<button type="button">重新載入</button></p>',r.querySelector("button").onclick=n}};return n()}export{ae as openReferendum};
