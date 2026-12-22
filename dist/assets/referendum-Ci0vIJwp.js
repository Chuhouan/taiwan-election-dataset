const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./referendum-map-D9mQcTli.js","./vendor-d3-D2f8k_U4.js"])))=>i.map(i=>d[i]);
import{_ as ee}from"./preload-helper-PPVm8Dsz.js";const W={general:"全臺公投",amendment:"修憲複決",local:"地方公投"},T=e=>Number.isFinite(e)?e.toLocaleString("en-US"):"—",w=e=>Number.isFinite(e)?(e*100).toFixed(2)+"%":"—",S=e=>Number.isFinite(e.yes)&&Number.isFinite(e.no)?e.yes+e.no:NaN,x=e=>e.yes/S(e),H=e=>e.invalid==null?(e.turnout??NaN)/100:(S(e)+e.invalid)/e.eligible,P=e=>(e.yes??NaN)/e.eligible,J={agree:x,turnout:H,electorate:P},M=e=>e.date.slice(0,4),z=e=>e.kind==="local"?e.area:W[e.kind],L=e=>String(e).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),A=(e,r)=>/^https:\/\/web\.cec\.gov\.tw\//.test(e)?`<a href="${L(e)}" target="_blank" rel="noopener noreferrer">${r} ↗</a>`:"";function te(e){return e.kind==="local"?"地方公投按各案公告記載結果。":e.kind==="amendment"?"同意票須超過選舉人總數的 50%。":e.number<=6?"投票率須達 50%，且同意票須超過有效票的一半。":"同意票須多於不同意票，且至少占投票權人數的 25%。"}function ne(e){const r=e.total,o=S(r),s=e.kind==="amendment"?"選舉人":"投票權人",b=e.kind==="amendment",d=e.kind==="general"&&e.number<=6,g=d?H(r):P(r),a=b||d?50:25,l=e.kind==="local"?"":'<div class="rf-threshold"><span>'+(d?"投票率":"同意票占"+s)+" <b>"+w(g)+'</b></span><div><i style="width:'+100*g+'%"></i><em style="left:'+a+'%"></em></div><span>門檻 '+a+"%</span></div>";return`<div class="rf-context">
      <span>${L(e.date.replaceAll("-"," / "))}</span>　${z(e)} · 第 ${e.number} 案
      <strong>${e.passed?"通過":"未通過"}</strong>
    </div>
    <h3>${L(D(e))}</h3>
    <div class="rf-ballots">
      <div><span>同意</span><b>${w(x(r))}</b><span>${T(r.yes)} 票</span></div>
      <span>有效票 ${T(o)}</span>
      <div><span>${T(r.no)} 票</span><b>${w(1-x(r))}</b><span>不同意</span></div>
    </div>
    <div class="rf-scale" aria-hidden="true"><i style="width:${100*x(r)}%"></i></div>
    ${l}
    <div class="rf-stats">
      ${d?"":"<span>投票率 <b>"+w(H(r))+"</b></span>"}
      ${d||e.kind==="local"?"<span>同意票占"+s+" <b>"+w(P(r))+"</b></span>":""}
      <span>${s} <b>${T(r.eligible)}</b> 人</span>
      <span>無效票 <b>${r.invalid==null?"未列":T(r.invalid)}</b></span>
    </div>
    <p class="rf-note">${te(e)}${r.invalid==null?" 此表僅列投票率，未推算無效票。":""}</p>`}function re(e){return`<div class="rf-foot">
      <span>案名為議題簡稱 · ${e.source?"原始計票表":"公告彙整"} · ${e.kind==="local"?"地方":"全臺"}結果</span>
      ${A(e.report,"中選會結果表")}
      ${e.regionReport?A(e.regionReport,e.regionReport.endsWith(".zip")?"縣市明細 ZIP":"縣市明細"):""}
      <button type="button" data-rf-method>來源與分母</button>
    </div>`}function ae(e){return`<h4>統計口徑</h4>
    <p>同意率與不同意率以有效票為分母。投票率以投票數（含無效票）除以投票權人數，複決採選舉人數。同意票占全體的比例包含未投票者在內。各地結果只描述當地票數，不另判定通過。</p>
    <p>依投票當年行政區和原表列名呈現，未作跨年地理對應。地方公投僅收錄原表與可核對的彙整表，未收錄不代表未舉行。</p>
    <h4>${e.source?"原始檔案 · SHA-256":"彙整資料"}</h4>
    ${e.source?`<p translate="no">${L(e.source)}</p>${Object.entries(e.sha256).map(([r,o])=>`<p class="rf-hash">${L(r)} <code>${L(o)}</code></p>`).join("")}`:"<p>本案採用中選會公開結果表，僅列出已核對的地區層級。</p>"}
    <p>${A(e.report,"投票結果表")}　${e.regionReport?A(e.regionReport,"地區原表"):""}</p>`}function se(e,r,o){const s=t=>e.querySelector(t),b=t=>t.kind==="local"?"local-"+M(t)+"-"+t.area+"-"+t.number:t.kind+"-"+t.number,d=new URL(location.href).searchParams,g=d.get("ballot");let a=g?r.findIndex(t=>b(t)===g):r.findIndex(t=>t.kind==="general"&&t.number===17),l=null,q=d.get("rf-view")==="map",p=Object.hasOwn(J,d.get("rf-metric"))?d.get("rf-metric"):"agree",v=["asc","source"].includes(d.get("rf-sort"))?d.get("rf-sort"):"desc";r[a]?.kind==="local"&&!d.has("rf-sort")&&(v="source");const E=s("#rf-link"),_=s("#rf-message");let Z;E.onclick=async()=>{const t=r[a];if(!t)return;const u=new URL("explore/?referendum=1",document.baseURI),c=u.searchParams;c.set("ballot",b(t)),q&&t.regions.length===22&&c.set("rf-view","map"),l!==null&&c.set("rf-county",t.regions[l].name),p!=="agree"&&c.set("rf-metric",p),v!=="desc"&&c.set("rf-sort",v);try{await navigator.clipboard.writeText(u.href),_.textContent="已複製",clearTimeout(Z),Z=setTimeout(()=>_.textContent="",2200)}catch{window.prompt("複製本案連結",u.href)}};const K=[...new Set(r.map(M))];s(".rf-body").innerHTML=`
    <div class="rf-list">
      <div class="rf-filters">
        <select aria-label="公投年份" id="rf-year"><option value="">全部年份</option>${K.map(t=>`<option value="${t}">${t} 年</option>`).join("")}</select>
        <select aria-label="投票類別" id="rf-kind"><option value="">全部類別</option>${Object.entries(W).map(([t,u])=>`<option value="${t}">${u}</option>`).join("")}</select>
      </div>
      <div class="rf-results" aria-label="查閱各案"></div>
    </div>
    <section class="rf-sheet" aria-label="投票結果">
      <div class="rf-summary"></div>
      <div class="rf-regions"></div>
      <div class="rf-source"></div>
    </section>`;const R=s("#rf-year"),C=s("#rf-kind"),N=s(".rf-results"),F=(t=!1)=>{const u=r.map((i,f)=>({d:i,i:f})).filter(({d:i})=>(!R.value||R.value===M(i))&&(!C.value||C.value===i.kind));!t&&!u.some(({i})=>i===a)&&(a=u[0]?.i??-1);let c="";N.innerHTML=u.map(({d:i,i:f})=>{const y=c===M(i)?"":`<h3>${M(i)}</h3>`;return c=M(i),`${y}<button type="button" data-rf-id="${f}" aria-pressed="${f===a}">
        <span>${i.kind==="general"?"第 "+i.number+" 案":z(i)}</span>
        <strong>${L(D(i))}</strong>
        <span class="rf-mini" title="同意票占有效票 ${w(x(i.total))}" aria-hidden="true"><i style="width:${100*x(i.total)}%"></i></span></button>`}).join("")||'<p>該年份未收錄此類投票</p><button type="button" data-rf-reset>顯示全部</button>',N.scrollTop=0;const $=N.querySelector("[aria-pressed=true]");if($&&$.scrollIntoView({block:"nearest"}),l=null,t&&g&&a>=0){const i=r[a].regions.findIndex(f=>f.children&&f.name===d.get("rf-county"));i>=0&&(l=i)}O()};function O(){const t=r[a],u=s(".rf-summary"),c=s(".rf-source"),$=s(".rf-regions");if(E.hidden=!t,_.textContent="",!t){e.querySelector("#rf-download")?.remove(),delete u.dataset.ballot,u.innerHTML=N.querySelector("[data-rf-id]")?"<h3>未收錄此案，請從左側選擇投票案</h3>":"<h3>無符合條件的投票案</h3>",c.replaceChildren(),$.replaceChildren();return}if(e.open&&e.classList.contains("atlas-history-page")){const n=new URL(location.href);n.searchParams.set("ballot",b(t)),n.searchParams.set("referendum","1");for(const m of["rf-county","rf-view","rf-metric","rf-sort"])n.searchParams.delete(m);l!=null&&n.searchParams.set("rf-county",t.regions[l].name),q&&t.regions.length===22&&n.searchParams.set("rf-view","map"),p!=="agree"&&n.searchParams.set("rf-metric",p),v!=="desc"&&n.searchParams.set("rf-sort",v),history.replaceState(null,"",n)}if(o){const n=e.querySelector("#rf-download")||document.createElement("button");n.id="rf-download",n.textContent="本案 CSV",n.onclick=()=>{const m=l===null?[{...t.total,name:z(t)},...t.regions]:t.regions[l].children,k=D(t),I=t.kind==="amendment"?"選舉人":"投票權人",j=h=>Number.isFinite(h)?h*100:null;o.csvTable(["日期","案別","範圍","同意","不同意","有效票","無效票",I+"數","投票率 (%)","同意占有效票 (%)","同意占"+I+" (%)","整案結果","來源"],m.map(h=>[t.date,o.editionText?.(k)||k,h.name,h.yes,h.no,S(h),h.invalid,h.eligible,j(H(h)),j(x(h)),j(P(h)),t.passed?"通過":"未通過",t.report]),b(t)+".csv")},E.before(n)}if(u.dataset.ballot=b(t),u.innerHTML=ne(t),c.innerHTML=re(t),!t.regions.length){$.innerHTML='<p class="rf-note">本案目前只收錄整體結果，尚無分區明細。</p>';return}const i=t.kind==="local"?"行政區":l===null?"縣市":"鄉鎮市區",f=l===null?t.regions:t.regions[l].children,y=J[p],G=l===null&&t.kind!=="local"&&f.length===22,U=G&&q,V=y(t.total),Q=t.area,X=f.map((n,m)=>({v:n,i:m})).sort(({v:n},{v:m})=>v==="source"?0:(y(n)-y(m))*(v==="asc"?1:-1)),B=p==="turnout"?["投票數",t.kind==="amendment"?"選舉人":"投票權人","無效票"]:["同意票","不同意票",p==="agree"?"有效票":t.kind==="amendment"?"選舉人":"投票權人"],Y=p==="electorate"?"同意占比":p==="turnout"?"投票率":"同意率";if($.innerHTML=`<div class="rf-tools">
      ${l===null?"":`<button type="button" data-rf-back>← 縣市</button><b>${L(t.regions[l].name)}</b>`}
      <b>${f.length} ${i}</b>
      ${G?`<div class="rf-switch" role="group" aria-label="縣市檢視">
        <button type="button" data-rf-view="table" aria-pressed="${!U}">列表</button>
        <button type="button" data-rf-view="map" aria-pressed="${U}">地圖</button>
      </div>`:""}
      ${f[0].children?"<span>選縣市查看鄉鎮市區</span>":f.length===25?"<span>依投票當年區劃</span>":""}
      <select aria-label="地區比較指標" id="rf-metric">
        <option value="agree">同意票占有效票</option>
        <option value="turnout">投票率</option>
        <option value="electorate">同意票占${t.kind==="amendment"?"選舉人":"投票權人"}</option>
      </select>
      <select aria-label="地區排序" id="rf-sort"><option value="desc">由高到低</option><option value="asc">由低到高</option><option value="source">原表順序</option></select>
    </div>
    <div class="rf-columns">
      <span>${i}${f[0].children?" ›":""}</span>
      <span><i></i>${Q} ${w(V)}</span>
      <span>${Y}</span>${B.map(n=>`<span>${n}</span>`).join("")}
    </div>
    <div class="rf-scroll" style="--rf-reference:${100*V}%">
      ${X.map(({v:n,i:m})=>{const k=n.children?"button":"div",I=p==="turnout"?[S(n)+n.invalid,n.eligible,n.invalid]:[n.yes,n.no,p==="agree"?S(n):n.eligible];return`<${k} class="rf-row" data-rf-position="${m}"${n.children?` type="button" data-rf-county="${m}"`:""}>
          <span>${L(n.name)}${n.children?" ›":""}</span>
          <span class="rf-track" aria-hidden="true"><i style="width:${Number.isFinite(y(n))?100*y(n):0}%;${p==="turnout"?"background:#567e9e":""}"></i></span>
          <b>${w(y(n))}</b>${I.map(j=>`<span>${T(j)}</span>`).join("")}
        </${k}>`}).join("")}
    </div>`,s("#rf-metric").value=p,s("#rf-sort").value=v,U){const n=document.createElement("div");n.className="rf-plane",n.innerHTML='<div class="rf-map"><span role="status">載入縣市界…</span></div><div class="rf-linked"><div class="rf-inspect"></div></div>',n.lastChild.append(s(".rf-columns"),s(".rf-scroll")),$.append(n);const m={rows:f,field:y,metric:p,baseline:V,pct:w,count:T,num:S,label:s("#rf-metric").selectedOptions[0].textContent,denominator:p==="turnout"?B[1]:B[2]};ee(async()=>{const{draw:k}=await import("./referendum-map-D9mQcTli.js");return{draw:k}},__vite__mapDeps([0,1]),import.meta.url).then(({draw:k})=>k(n,m)).catch(()=>{n.querySelector(".rf-map").textContent="縣市界無法對應，請切回列表。"})}}e.addEventListener("change",t=>{if(t.target===R||t.target===C)return F();if(t.target.id==="rf-metric")p=t.target.value;else if(t.target.id==="rf-sort")v=t.target.value;else return;O(),s("#"+t.target.id)?.focus({preventScroll:!0})}),e.addEventListener("click",t=>{const u=t.target.closest("button");if(!u)return;const c=u.dataset;if("rfReset"in c){R.value=C.value="",F();return}if("rfId"in c)N.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed","false"),u.setAttribute("aria-pressed","true"),a=Number(c.rfId),v=r[a].kind==="local"?"source":"desc",l=null;else if("rfView"in c)q=c.rfView==="map";else if("rfCounty"in c)l=Number(c.rfCounty);else if("rfBack"in c)l=null;else if("rfMethod"in c){const $=s(".rf-method");$.querySelector(".rf-method-text").innerHTML=ae(r[a]),$.showModal();return}else return;O()}),F(!0)}function ie(e=o=>o.showModal(),r){let o=document.getElementById("referendum-dialog");if(o){o.open||e(o);return}o=document.createElement("dialog"),o.id="referendum-dialog",o.setAttribute("aria-labelledby","rf-heading"),o.innerHTML=`<div class="rf-head">
    <h2 id="rf-heading">公投與複決</h2>
    <span id="rf-coverage"></span>
    <span id="rf-message" role="status"></span><button type="button" id="rf-link" hidden>複製本案連結</button>
    <form method="dialog"><button type="submit" aria-label="關閉公投與複決">關閉 ×</button></form>
    </div>
    <div class="rf-body"><p role="status">讀取投票結果…</p></div>
    <dialog class="rf-method" aria-label="來源與分母"><form method="dialog"><button type="submit">關閉 ×</button></form><div class="rf-method-text"></div></dialog>`,document.body.append(o),e(o);const s=async()=>{try{const b=await fetch(new URL("referendum.json",document.baseURI));if(!b.ok)throw Error(b.status);const d=await b.json();if(o.querySelector("#rf-coverage").textContent=Object.entries(W).map(([g,a])=>a+" "+d.filter(l=>l.kind===g).length+" 案").join("　"),r?.electionIndex){const g=new Map((await r.electionIndex().catch(()=>[])).filter(a=>a.ballot).map(a=>[a.ballot,a.date]));for(const a of d)a.kind==="local"&&a.date.length===4&&(a.date=g.get("local-"+a.date+"-"+a.area+"-"+a.number)||a.date)}se(o,d,r)}catch{const b=o.querySelector(".rf-body");b.innerHTML='<p role="alert">投票資料未能載入。<button type="button">重新載入</button></p>',b.querySelector("button").onclick=s}};return s()}function D(e){return e.title}export{ie as openReferendum};
