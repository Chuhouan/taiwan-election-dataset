const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./referendum-map-2xGFFP11.js","./vendor-d3-BturnttK.js"])))=>i.map(i=>d[i]);
import{_ as Q}from"./preload-helper-PPVm8Dsz.js";const E={general:"全臺公投",amendment:"修憲複決",local:"地方公投"},h=e=>Number.isFinite(e)?e.toLocaleString("en-US"):"—",$=e=>Number.isFinite(e)?(e*100).toFixed(2)+"%":"—",L=e=>Number.isFinite(e.yes)&&Number.isFinite(e.no)?e.yes+e.no:NaN,x=e=>e.yes/L(e),V=e=>e.invalid==null?(e.turnout??NaN)/100:(L(e)+e.invalid)/e.eligible,B=e=>(e.yes??NaN)/e.eligible,P={agree:x,turnout:V,electorate:B},w=e=>e.date.slice(0,4),z=e=>e.kind==="local"?e.area:E[e.kind],g=e=>String(e).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),j=(e,n)=>/^https:\/\/web\.cec\.gov\.tw\//.test(e)?`<a href="${g(e)}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`:"";function X(e){return e.kind==="local"?"地方公投按各案公告記載結果。":e.kind==="amendment"?"同意票須超過選舉人總數的 50%。":e.number<=6?"投票率須達 50%，且同意票須超過有效票的一半。":"同意票須多於不同意票，且至少占投票權人數的 25%。"}function Y(e){const n=e.total,a=L(n),u=e.kind==="amendment"?"選舉人":"投票權人";return`<div class="rf-context">
      <span>${g(e.date.replaceAll("-"," / "))}</span>　${z(e)} · 第 ${e.number} 案
      <strong>${e.passed?"通過":"未通過"}</strong>
    </div>
    <h3>${g(e.title)}</h3>
    <div class="rf-ballots">
      <div><span>同意</span><b>${$(x(n))}</b><span>${h(n.yes)} 票</span></div>
      <span>有效票 ${h(a)}</span>
      <div><span>${h(n.no)} 票</span><b>${$(1-x(n))}</b><span>不同意</span></div>
    </div>
    <div class="rf-scale" aria-hidden="true"><i style="width:${100*x(n)}%"></i></div>
    <div class="rf-stats">
      <span>投票率 <b>${$(V(n))}</b></span>
      <span>同意票占${u} <b>${$(B(n))}</b></span>
      <span>${u} <b>${h(n.eligible)}</b> 人</span>
      <span>無效票 <b>${n.invalid==null?"未列":h(n.invalid)}</b></span>
    </div>
    <p class="rf-note">${X(e)}${n.invalid==null?" 此表僅列投票率，未推算無效票。":""}</p>`}function ee(e){return`<div class="rf-foot">
      <span>案名為議題簡稱 · ${e.source?"原始計票表":"公告彙整"} · ${e.kind==="local"?"地方":"全臺"}結果</span>
      ${j(e.report,"中選會結果表")}
      ${e.regionReport?j(e.regionReport,e.regionReport.endsWith(".zip")?"縣市明細 ZIP":"縣市明細"):""}
      <button type="button" data-rf-method>來源與分母</button>
    </div>`}function te(e){return`<h4>統計口徑</h4>
    <p>同意率與不同意率以有效票為分母。投票率以投票數（含無效票）除以投票權人數，複決採選舉人數。同意票占全體的比例包含未投票者在內。各地結果只描述當地票數，不另判定通過。</p>
    <p>依投票當年行政區和原表列名呈現，未作跨年地理對應。地方公投僅收錄原表與可核對的彙整表，未收錄不代表未舉行。</p>
    <h4>${e.source?"原始檔案 · SHA-256":"彙整資料"}</h4>
    ${e.source?`<p translate="no">${g(e.source)}</p>${Object.entries(e.sha256).map(([n,a])=>`<p class="rf-hash">${g(n)} <code>${g(a)}</code></p>`).join("")}`:"<p>本案採用中選會公開結果表，僅列出已核對的地區層級。</p>"}
    <p>${j(e.report,"投票結果表")}　${e.regionReport?j(e.regionReport,"地區原表"):""}</p>`}function ne(e,n){const a=t=>e.querySelector(t),u=t=>t.kind==="local"?"local-"+w(t)+"-"+t.area+"-"+t.number:t.kind+"-"+t.number,f=new URL(location.href).searchParams,T=f.get("ballot");let p=T?n.findIndex(t=>u(t)===T):n.findIndex(t=>t.kind==="general"&&t.number===17),l=null,R=f.get("rf-view")==="map",d=Object.hasOwn(P,f.get("rf-metric"))?f.get("rf-metric"):"agree",y=["asc","source"].includes(f.get("rf-sort"))?f.get("rf-sort"):"desc";const O=a("#rf-link"),q=a("#rf-message");let F;O.onclick=async()=>{const t=n[p];if(!t)return;const i=new URL("explore/?referendum=1",document.baseURI),o=i.searchParams;o.set("ballot",u(t)),R&&t.regions.length===22&&o.set("rf-view","map"),l!==null&&o.set("rf-county",t.regions[l].name),d!=="agree"&&o.set("rf-metric",d),y!=="desc"&&o.set("rf-sort",y);try{await navigator.clipboard.writeText(i.href),q.textContent="已複製",clearTimeout(F),F=setTimeout(()=>q.textContent="",2200)}catch{window.prompt("複製本案連結",i.href)}};const D=[...new Set(n.map(w))];a(".rf-body").innerHTML=`
    <div class="rf-list">
      <div class="rf-filters">
        <select aria-label="公投年份" id="rf-year"><option value="">全部年份</option>${D.map(t=>`<option value="${t}">${t} 年</option>`).join("")}</select>
        <select aria-label="投票類別" id="rf-kind"><option value="">全部類別</option>${Object.entries(E).map(([t,i])=>`<option value="${t}">${i}</option>`).join("")}</select>
      </div>
      <div class="rf-results" aria-label="查閱各案"></div>
    </div>
    <section class="rf-sheet" aria-label="投票結果">
      <div class="rf-summary"></div>
      <div class="rf-regions"></div>
      <div class="rf-source"></div>
    </section>`;const N=a("#rf-year"),S=a("#rf-kind"),M=a(".rf-results"),H=(t=!1)=>{const i=n.map((s,c)=>({d:s,i:c})).filter(({d:s})=>(!N.value||N.value===w(s))&&(!S.value||S.value===s.kind));!t&&!i.some(({i:s})=>s===p)&&(p=i[0]?.i??-1);let o="";M.innerHTML=i.map(({d:s,i:c})=>{const m=o===w(s)?"":`<h3>${w(s)}</h3>`;return o=w(s),`${m}<button type="button" data-rf-id="${c}" aria-pressed="${c===p}">
        <span>${s.kind==="general"?"第 "+s.number+" 案":z(s)}</span>
        <strong>${g(s.title)}</strong>
        <span class="rf-mini" title="同意票占有效票 ${$(x(s.total))}" aria-hidden="true"><i style="width:${100*x(s.total)}%"></i></span></button>`}).join("")||'<p>該年份未收錄此類投票</p><button type="button" data-rf-reset>顯示全部</button>',M.scrollTop=0;const b=M.querySelector("[aria-pressed=true]");if(b&&b.scrollIntoView({block:"nearest"}),l=null,t&&T&&p>=0){const s=n[p].regions.findIndex(c=>c.children&&c.name===f.get("rf-county"));s>=0&&(l=s)}C()};function C(){const t=n[p],i=a(".rf-summary"),o=a(".rf-source"),b=a(".rf-regions");if(O.hidden=!t,q.textContent="",!t){i.innerHTML=M.querySelector("[data-rf-id]")?"<h3>未收錄此案，請從左側選擇投票案</h3>":"<h3>無符合條件的投票案</h3>",o.replaceChildren(),b.replaceChildren();return}if(i.innerHTML=Y(t),o.innerHTML=ee(t),!t.regions.length){b.innerHTML='<p class="rf-note">本案目前只收錄整體結果，尚無分區明細。</p>';return}const s=t.kind==="local"?"行政區":l===null?"縣市":"鄉鎮市區",c=l===null?t.regions:t.regions[l].children,m=P[d],U=l===null&&t.kind!=="local"&&c.length===22,I=U&&R,A=m(t.total),W=t.area,Z=c.map((r,v)=>({v:r,i:v})).sort(({v:r},{v})=>y==="source"?0:(m(r)-m(v))*(y==="asc"?1:-1)),_=d==="turnout"?["投票數",t.kind==="amendment"?"選舉人":"投票權人","無效票"]:["同意票","不同意票",d==="agree"?"有效票":t.kind==="amendment"?"選舉人":"投票權人"],G=d==="electorate"?"同意占比":d==="turnout"?"投票率":"同意率";if(b.innerHTML=`<div class="rf-tools">
      ${l===null?"":`<button type="button" data-rf-back>← 縣市</button><b>${g(t.regions[l].name)}</b>`}
      <b>${c.length} ${s}</b>
      ${U?`<div class="rf-switch" role="group" aria-label="縣市檢視">
        <button type="button" data-rf-view="table" aria-pressed="${!I}">列表</button>
        <button type="button" data-rf-view="map" aria-pressed="${I}">地圖</button>
      </div>`:""}
      ${c[0].children?"<span>選縣市查看鄉鎮市區</span>":c.length===25?"<span>依投票當年區劃</span>":""}
      <select aria-label="地區比較指標" id="rf-metric">
        <option value="agree">同意票占有效票</option>
        <option value="turnout">投票率</option>
        <option value="electorate">同意票占${t.kind==="amendment"?"選舉人":"投票權人"}</option>
      </select>
      <select aria-label="地區排序" id="rf-sort"><option value="desc">由高到低</option><option value="asc">由低到高</option><option value="source">原表順序</option></select>
    </div>
    <div class="rf-columns">
      <span>${s}${c[0].children?" ›":""}</span>
      <span><i></i>${W} ${$(A)}</span>
      <span>${G}</span>${_.map(r=>`<span>${r}</span>`).join("")}
    </div>
    <div class="rf-scroll" style="--rf-reference:${100*A}%">
      ${Z.map(({v:r,i:v})=>{const k=r.children?"button":"div",J=d==="turnout"?[L(r)+r.invalid,r.eligible,r.invalid]:[r.yes,r.no,d==="agree"?L(r):r.eligible];return`<${k} class="rf-row" data-rf-position="${v}"${r.children?` type="button" data-rf-county="${v}"`:""}>
          <span>${g(r.name)}${r.children?" ›":""}</span>
          <span class="rf-track" aria-hidden="true"><i style="width:${Number.isFinite(m(r))?100*m(r):0}%;${d==="turnout"?"background:#567e9e":""}"></i></span>
          <b>${$(m(r))}</b>${J.map(K=>`<span>${h(K)}</span>`).join("")}
        </${k}>`}).join("")}
    </div>`,a("#rf-metric").value=d,a("#rf-sort").value=y,I){const r=document.createElement("div");r.className="rf-plane",r.innerHTML='<div class="rf-map"><span role="status">載入縣市界…</span></div><div class="rf-linked"><div class="rf-inspect"></div></div>',r.lastChild.append(a(".rf-columns"),a(".rf-scroll")),b.append(r);const v={rows:c,field:m,metric:d,baseline:A,pct:$,count:h,num:L,label:a("#rf-metric").selectedOptions[0].textContent,denominator:d==="turnout"?_[1]:_[2]};Q(async()=>{const{draw:k}=await import("./referendum-map-2xGFFP11.js");return{draw:k}},__vite__mapDeps([0,1]),import.meta.url).then(({draw:k})=>k(r,v)).catch(()=>{r.querySelector(".rf-map").textContent="縣市界無法對應，請切回列表。"})}}e.addEventListener("change",t=>{if(t.target===N||t.target===S)return H();if(t.target.id==="rf-metric")d=t.target.value;else if(t.target.id==="rf-sort")y=t.target.value;else return;C(),a("#"+t.target.id)?.focus({preventScroll:!0})}),e.addEventListener("click",t=>{const i=t.target.closest("button");if(!i)return;const o=i.dataset;if("rfReset"in o){N.value=S.value="",H();return}if("rfId"in o)M.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed","false"),i.setAttribute("aria-pressed","true"),p=Number(o.rfId),l=null;else if("rfView"in o)R=o.rfView==="map";else if("rfCounty"in o)l=Number(o.rfCounty);else if("rfBack"in o)l=null;else if("rfMethod"in o){const b=a(".rf-method");b.querySelector(".rf-method-text").innerHTML=te(n[p]),b.showModal();return}else return;C()}),H(!0)}function ae(e=n=>n.showModal()){let n=document.getElementById("referendum-dialog");if(n){n.open||e(n);return}n=document.createElement("dialog"),n.id="referendum-dialog",n.setAttribute("aria-labelledby","rf-heading"),n.innerHTML=`<div class="rf-head">
    <h2 id="rf-heading">公投與複決</h2>
    <span id="rf-coverage"></span>
    <span id="rf-message" role="status"></span><button type="button" id="rf-link" hidden>複製本案連結</button>
    <form method="dialog"><button type="submit" aria-label="關閉公投與複決">關閉 ×</button></form>
    </div>
    <div class="rf-body"><p role="status">讀取投票結果…</p></div>
    <dialog class="rf-method" aria-label="來源與分母"><form method="dialog"><button type="submit">關閉 ×</button></form><div class="rf-method-text"></div></dialog>`,document.body.append(n),e(n);const a=async()=>{try{const u=await fetch(new URL("referendum.json",document.baseURI));if(!u.ok)throw Error(u.status);const f=await u.json();n.querySelector("#rf-coverage").textContent=Object.entries(E).map(([T,p])=>p+" "+f.filter(l=>l.kind===T).length+" 案").join("　"),ne(n,f)}catch{const u=n.querySelector(".rf-body");u.innerHTML='<p role="alert">投票資料未能載入。<button type="button">重新載入</button></p>',u.querySelector("button").onclick=a}};return a()}export{ae as openReferendum};
