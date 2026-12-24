const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./referendum-map-uBtljVRk.js","./vendor-d3-CvcQzpUK.js","./shore-CK4I1oWB.js"])))=>i.map(i=>d[i]);
import{_ as ee}from"./preload-helper-PPVm8Dsz.js";const V={general:"全臺公投",amendment:"修憲複決",local:"地方公投"},N=e=>Number.isFinite(e)?e.toLocaleString("en-US"):"—",v=e=>Number.isFinite(e)?(e*100).toFixed(2)+"%":"—",T=e=>Number.isFinite(e.yes)&&Number.isFinite(e.no)?e.yes+e.no:NaN,x=e=>e.yes/T(e),A=e=>e.invalid==null?(e.turnout??NaN)/100:(T(e)+e.invalid)/e.eligible,O=e=>(e.yes??NaN)/e.eligible,B={agree:x,turnout:A,electorate:O},M=e=>e.date.slice(0,4),D=e=>e.kind==="local"?e.area:V[e.kind],S=e=>String(e).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");function te(e){return e.kind==="local"?"地方公投按各案公告記載結果。":e.kind==="amendment"?"同意票須超過選舉人總數的 50%。":e.number<=6?"投票率須達 50%，且同意票須超過有效票的一半。":"同意票須多於不同意票，且至少占投票權人數的 25%。"}function ne(e){const i=e.total,a=T(i),g=e.kind==="amendment"?"選舉人":"投票權人",o=e.kind==="amendment",b=e.kind==="general"&&e.number<=6,c=b?A(i):O(i),s=o||b?50:25,$=m=>Number.isFinite(m)?"width:"+Math.min(100,Math.max(0,m*100))+"%":"display:none",F=b?"投票率":"同意票占"+g,p=e.kind==="local"?"":'<div class="rf-threshold"><span>'+F+" <b>"+v(c)+'</b></span><div><i style="'+$(c)+'"></i><em style="left:'+s+'%"></em></div><span>門檻 '+(o?"&gt; ":"≥ ")+s+"%</span></div>";return`<div class="rf-context">
      <span>${S(e.date.replaceAll("-"," / "))}</span>　${D(e)} · 第 ${e.number} 案
      <strong>${e.passed?"通過":"未通過"}</strong>
    </div>
    <h3>${S(W(e))}</h3>
    <div class="rf-result-grid"><div class="rf-votes">
    <div class="rf-ballots">
      <div><span>同意</span><b>${v(x(i))}</b><span>${N(i.yes)} 票</span></div>
      <span>有效票 ${N(a)}</span>
      <div><span>${N(i.no)} 票</span><b>${v(1-x(i))}</b><span>不同意</span></div>
    </div>
    <div class="rf-scale" aria-hidden="true" ${Number.isFinite(x(i))?"":"hidden"}><i style="${$(x(i))}"></i></div>
    <div class="rf-rail-labels" aria-hidden="true" hidden><span>0%</span><span>50%</span><span>100%</span></div></div>
    <div class="rf-law">
    ${p}
    <p class="rf-criterion">${te(e)}</p>
    <div class="rf-stats">
      ${b?"":"<span>投票率 <b>"+v(A(i))+"</b></span>"}
      ${b||e.kind==="local"?"<span>同意票占"+g+" <b>"+v(O(i))+"</b></span>":""}
      <span>${g} <b>${N(i.eligible)}</b> 人</span>
      <span>無效票 <b>${i.invalid==null?"未列":N(i.invalid)}</b></span>
    </div>
    ${i.invalid==null?'<p class="rf-note">原表未列無效票。</p>':""}</div></div>`}function ae(e,i){const a=t=>e.querySelector(t),g=t=>t.kind==="local"?"local-"+M(t)+"-"+t.area+"-"+t.number:t.kind+"-"+t.number,o=new URL(location.href).searchParams,b=o.get("ballot");let c=b?i.findIndex(t=>g(t)===b):i.findIndex(t=>t.kind==="general"&&t.number===17),s=null,$=o.get("rf-view")==="map",F=o.get("rf-view")==="gap",p=Object.hasOwn(B,o.get("rf-metric"))?o.get("rf-metric"):"agree",m=["asc","source"].includes(o.get("rf-sort"))?o.get("rf-sort"):"desc";i[c]?.kind==="local"&&!o.has("rf-sort")&&(m="source");const z=[...new Set(i.map(M))];a(".rf-body").innerHTML=`
    <div class="rf-list" hidden>
      <div class="rf-filters"><h3>投票案總覽</h3>
        <select aria-label="公投年份" id="rf-year"><option value="">全部年份</option>${z.map(t=>`<option value="${t}">${t} 年</option>`).join("")}</select>
        <select aria-label="投票類別" id="rf-kind"><option value="">全部類別</option>${Object.entries(V).map(([t,f])=>`<option value="${t}">${f}</option>`).join("")}</select>
      </div>
      <div class="rf-index-head" aria-hidden="true"><span>投票日</span><span>議題</span><span>公告結果</span><span>同意率</span><span>投票率</span></div>
      <div class="rf-results" aria-label="查閱各案"></div>
    </div>
    <section class="rf-sheet" aria-label="投票結果">
      <nav class="rf-dossier-nav"><button type="button" data-rf-catalog>投票案總覽</button>
      <button type="button" data-rf-step="-1" aria-label="前一案">‹ 前一案</button>
      <button type="button" data-rf-step="1" aria-label="後一案">後一案 ›</button>
      </nav>
      <div class="rf-summary"></div>
      <div class="rf-regions"></div>

    </section>`;function H(t){a(".rf-list").hidden=!t,a(".rf-sheet").hidden=t,e.classList.toggle("rf-catalog-open",t),a(".rf-body").scrollTop=0}const L=a("#rf-year"),j=a("#rf-kind"),q=a(".rf-results"),I=(t=!1)=>{const f=i.map((r,d)=>({d:r,i:d})).filter(({d:r})=>(!L.value||L.value===M(r))&&(!j.value||j.value===r.kind));!t&&!f.some(({i:r})=>r===c)&&(c=f[0]?.i??-1);let l="";q.innerHTML=f.map(({d:r,i:d})=>{const P=l===M(r)?"":`<h3>${M(r)}</h3>`;return l=M(r),`${P}<button type="button" data-rf-id="${d}" aria-pressed="${d===c}">
        <span>${r.kind==="general"?"第 "+r.number+" 案":D(r)}</span>
        <time>${S(r.date)}</time>
        <strong>${S(W(r))}</strong>
        <span class="rf-index-status" data-passed="${r.passed}">${r.passed?"通過":"未通過"}</span>
        <span class="rf-index-rate">${v(x(r.total))}<i class="rf-mini" aria-hidden="true"><i style="width:${100*x(r.total)}%"></i></i></span>
        <span class="rf-index-turnout">${v(A(r.total))}</span></button>`}).join("")||'<p>該年份未收錄此類投票</p><button type="button" data-rf-reset>顯示全部</button>',q.scrollTop=0;const y=q.querySelector("[aria-pressed=true]");if(y&&e.classList.contains("rf-catalog-open")&&L.value&&y.scrollIntoView({block:"nearest"}),s=null,t&&b&&c>=0){const r=i[c].regions.findIndex(d=>d.children&&d.name===o.get("rf-county"));r>=0&&(s=r)}C()};function C(){const t=i[c],f=a(".rf-summary"),l=a(".rf-regions");for(const n of e.querySelectorAll("[data-rf-step]"))n.disabled=!i[c+Number(n.dataset.rfStep)];if(!t){delete f.dataset.ballot,f.innerHTML=q.querySelector("[data-rf-id]")?"<h3>未收錄此案，請從左側選擇投票案</h3>":"<h3>無符合條件的投票案</h3>",l.replaceChildren();return}if(e.open&&e.classList.contains("atlas-history-page")){const n=new URL(location.href);n.searchParams.set("ballot",g(t)),n.searchParams.set("referendum","1");for(const u of["rf-county","rf-view","rf-metric","rf-sort"])n.searchParams.delete(u);s!=null&&n.searchParams.set("rf-county",t.regions[s].name),$&&t.regions.length===22&&n.searchParams.set("rf-view","map"),F&&n.searchParams.set("rf-view","gap"),p!=="agree"&&n.searchParams.set("rf-metric",p),m!=="desc"&&n.searchParams.set("rf-sort",m),history.replaceState(null,"",n)}if(f.dataset.ballot=g(t),f.innerHTML=ne(t),!t.regions.length){l.innerHTML='<p class="rf-note">本案目前只收錄整體結果，尚無分區明細。</p>';return}const y=t.kind==="local"?"行政區":s===null?"縣市":"鄉鎮市區",r=s===null?t.regions:t.regions[s].children,d=B[p],P=s===null&&t.kind!=="local"&&r.length===22,E=P&&$,w=d(t.total),G=t.area,_=n=>Number.isFinite(d(n))&&Number.isFinite(w)?d(n)-w:NaN,k=matchMedia("(min-width:1024px)").matches&&F&&Number.isFinite(w)&&r.length>1,J=k?Math.max(.01,...r.map(_).filter(Number.isFinite).map(Math.abs)):1;function K(n){const u=_(n);return!k||!Number.isFinite(u)?v(d(n)):(u>0?"+":"")+(100*u).toFixed(2)}function Q(n){if(!Number.isFinite(d(n)))return"";if(!k)return'<i style="width:'+100*d(n)+"%;"+(p==="turnout"?"background:#567e9e":"")+'"></i>';const u=50*_(n)/J;return'<i style="margin-left:'+(50+Math.min(0,u))+"%;width:"+Math.abs(u)+"%;background:var("+(u<0?"--rf-no":"--rf-yes")+')"></i>'}const X=r.map((n,u)=>({v:n,i:u})).sort(({v:n},{v:u})=>m==="source"?0:(d(n)-d(u))*(m==="asc"?1:-1)),R=p==="turnout"?["投票數",t.kind==="amendment"?"選舉人":"投票權人","無效票"]:["同意票","不同意票",p==="agree"?"有效票":t.kind==="amendment"?"選舉人":"投票權人"],U=p==="electorate"?"同意占比":p==="turnout"?"投票率":"同意率";if(l.innerHTML=`<div class="rf-tools">
      ${s===null?"":`<button type="button" data-rf-back>← 縣市</button><b>${S(t.regions[s].name)}</b>`}
      <b>${r.length} ${y}</b>
      ${r.length>1?`<div class="rf-switch" role="group" aria-label="地區檢視">
        <button type="button" data-rf-view="table" aria-pressed="${!E&&!k}">列表</button>
        ${Number.isFinite(w)?'<button class="rf-difference" type="button" data-rf-view="gap" aria-pressed="'+k+'">與整體差</button>':""}
        ${P?'<button type="button" data-rf-view="map" aria-pressed="'+E+'">地圖</button>':""}
      </div>`:""}
      ${r[0].children?"<span>選縣市查看鄉鎮市區</span>":r.length===25?"<span>依投票當年區劃</span>":""}
      <select aria-label="地區比較指標" id="rf-metric">
        <option value="agree">同意票占有效票</option>
        <option value="turnout">投票率</option>
        <option value="electorate">同意票占${t.kind==="amendment"?"選舉人":"投票權人"}</option>
      </select>
      <select aria-label="地區排序" id="rf-sort"><option value="desc">由高到低</option><option value="asc">由低到高</option><option value="source">原表順序</option></select>
    </div>
    <div class="rf-columns">
      <span>${y}${r[0].children?" ›":""}</span>
      <span><i></i>${G} ${v(w)}${k?" · 左低右高":""}</span>
      <span>${k?"百分點差":U}</span>${R.map(n=>`<span>${n}</span>`).join("")}
    </div>
    <div class="rf-scroll" style="--rf-reference:${k?50:100*w}%">
      ${X.map(({v:n,i:u})=>{const h=n.children?"button":"div",Y=p==="turnout"?[T(n)+n.invalid,n.eligible,n.invalid]:[n.yes,n.no,p==="agree"?T(n):n.eligible];return`<${h} class="rf-row" data-rf-position="${u}"${n.children?` type="button" data-rf-county="${u}"`:""}>
          <span>${S(n.name)}${n.children?" ›":""}</span>
          <span class="rf-track" title="${U} ${v(d(n))}" aria-hidden="true">${Q(n)}</span>
          <b>${K(n)}</b>${Y.map(Z=>`<span>${N(Z)}</span>`).join("")}
        </${h}>`}).join("")}
    </div>`,a("#rf-metric").value=p,a("#rf-sort").value=m,E){if(innerWidth>=1024){const h=document.createElement("details");h.className="rf-rule",h.innerHTML="<summary>通過條件與票數</summary>",h.append(a(".rf-criterion"),a(".rf-stats")),a(".rf-law").append(h)}const n=document.createElement("div");n.className="rf-plane",n.innerHTML='<div class="rf-map"><span role="status">載入縣市界…</span></div><div class="rf-linked"><div class="rf-inspect"></div></div>',n.lastChild.append(a(".rf-columns"),a(".rf-scroll")),l.append(n);const u={rows:r,field:d,metric:p,baseline:w,pct:v,count:N,num:T,label:a("#rf-metric").selectedOptions[0].textContent,denominator:p==="turnout"?R[1]:R[2]};ee(async()=>{const{draw:h}=await import("./referendum-map-uBtljVRk.js");return{draw:h}},__vite__mapDeps([0,1,2]),import.meta.url).then(({draw:h})=>h(n,u)).catch(()=>{n.querySelector(".rf-map").textContent="縣市界無法對應，請切回列表。"})}}e.addEventListener("change",t=>{if(t.target===L||t.target===j)return I();if(t.target.id==="rf-metric")p=t.target.value;else if(t.target.id==="rf-sort")m=t.target.value;else return;C(),a("#"+t.target.id)?.focus({preventScroll:!0})}),e.addEventListener("click",t=>{const f=t.target.closest("button");if(!f)return;const l=f.dataset;if("rfReset"in l){L.value=j.value="",I();return}if("rfCatalog"in l){H(!0),a("#rf-year").focus({preventScroll:!0});return}if("rfStep"in l){const y=c+Number(l.rfStep),r=i[y];if(!r)return;c=y,L.value=j.value="",m=r.kind==="local"?"source":"desc",I();return}if("rfId"in l)H(!1),a(".rf-body").scrollTop=0,q.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed","false"),f.setAttribute("aria-pressed","true"),c=Number(l.rfId),m=i[c].kind==="local"?"source":"desc",s=null;else if("rfView"in l)$=l.rfView==="map",F=l.rfView==="gap";else if("rfCounty"in l)s=Number(l.rfCounty);else if("rfBack"in l)s=null;else return;C()}),H(!1),I(!0)}function se(e=a=>a.showModal(),i){let a=document.getElementById("referendum-dialog");if(a){a.open||e(a);return}a=document.createElement("dialog"),a.id="referendum-dialog",a.setAttribute("aria-labelledby","rf-heading"),a.innerHTML=`<div class="rf-head">
    <h2 id="rf-heading">公投與複決</h2>
    <span id="rf-coverage"></span>
    <form method="dialog"><button type="submit" aria-label="關閉公投與複決">關閉 ×</button></form>
    </div>
    <div class="rf-body"><p role="status">讀取投票結果…</p></div>`,document.body.append(a),e(a);const g=async()=>{try{const o=await fetch(new URL("referendum.json",document.baseURI));if(!o.ok)throw Error(o.status);const b=await o.json();if(a.querySelector("#rf-coverage").textContent=Object.entries(V).map(([c,s])=>s+" "+b.filter($=>$.kind===c).length+" 案").join("　"),i?.electionIndex){const c=new Map((await i.electionIndex().catch(()=>[])).filter(s=>s.ballot).map(s=>[s.ballot,s.date]));for(const s of b)s.kind==="local"&&s.date.length===4&&(s.date=c.get("local-"+s.date+"-"+s.area+"-"+s.number)||s.date)}ae(a,b)}catch{const o=a.querySelector(".rf-body");o.innerHTML='<p role="alert">投票資料未能載入。<button type="button">重新載入</button></p>',o.querySelector("button").onclick=g}};return g()}function W(e){return e.title}export{se as openReferendum};
