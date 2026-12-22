import "../styles/referendum.css";

// The firewalls between ballot types matter. An affirmative majority of valid
// ballots is not necessarily a passing referendum, and local votes do not
// determine the result of a whole-island ballot.
const labels = {
  general: "全臺公投",
  amendment: "修憲複決",
  local: "地方公投",
};
const count = (n) => Number.isFinite(n) ? n.toLocaleString("en-US") : "—";
const pct = (rate) => Number.isFinite(rate) ? (rate * 100).toFixed(2) + "%" : "—";
const num = (row) => Number.isFinite(row.yes) && Number.isFinite(row.no) ? row.yes + row.no : NaN;
const agree = (row) => row.yes / num(row);
const turnout = (row) =>
  row.invalid == null
    ? (row.turnout ?? NaN) / 100
    : (num(row) + row.invalid) / row.eligible;
const electorate = (row) => (row.yes ?? NaN) / row.eligible;
const rates = { agree, turnout, electorate };
const year = (item) => item.date.slice(0, 4);
const rowName = (item) =>
  item.kind === "local" ? item.area : labels[item.kind];
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (url, text) =>
  /^https:\/\/web\.cec\.gov\.tw\//.test(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`
    : "";

function criterion(item) {
  if (item.kind === "local") return "地方公投按各案公告記載結果。";
  if (item.kind === "amendment") return "同意票須超過選舉人總數的 50%。";
  if (item.number <= 6) return "投票率須達 50%，且同意票須超過有效票的一半。";
  return "同意票須多於不同意票，且至少占投票權人數的 25%。";
}

function headline(item) {
  const row = item.total,
    total = num(row),
    eligible = item.kind === "amendment" ? "選舉人" : "投票權人";
  const amendment=item.kind==="amendment";
  const legacy=item.kind==="general" && item.number<=6;
  const ruleValue=legacy?turnout(row):electorate(row);
  const threshold=amendment||legacy?50:25;
  const measure=item.kind==="local"?"":'<div class="rf-threshold"><span>'+(legacy?"投票率":"同意票占"+eligible)+' <b>'+pct(ruleValue)+'</b></span><div><i style="width:'+100*ruleValue+'%"></i><em style="left:'+threshold+'%"></em></div><span>門檻 '+threshold+'%</span></div>';
  return `<div class="rf-context">
      <span>${esc(item.date.replaceAll("-", " / "))}</span>　${rowName(item)} · 第 ${item.number} 案
      <strong>${item.passed ? "通過" : "未通過"}</strong>
    </div>
    <h3>${esc(ballotTitle(item))}</h3>
    <div class="rf-ballots">
      <div><span>同意</span><b>${pct(agree(row))}</b><span>${count(row.yes)} 票</span></div>
      <span>有效票 ${count(total)}</span>
      <div><span>${count(row.no)} 票</span><b>${pct(1 - agree(row))}</b><span>不同意</span></div>
    </div>
    <div class="rf-scale" aria-hidden="true"><i style="width:${100 * agree(row)}%"></i></div>
    ${measure}
    <div class="rf-stats">
      ${legacy?"":'<span>投票率 <b>'+pct(turnout(row))+'</b></span>'}
      ${legacy||item.kind==="local"?'<span>同意票占'+eligible+' <b>'+pct(electorate(row))+'</b></span>':""}
      <span>${eligible} <b>${count(row.eligible)}</b> 人</span>
      <span>無效票 <b>${row.invalid == null ? "未列" : count(row.invalid)}</b></span>
    </div>
    <p class="rf-note">${criterion(item)}${row.invalid == null ? " 此表僅列投票率，未推算無效票。" : ""}</p>`;
}

function sources(item) {
  return `<div class="rf-foot">
      <span>案名為議題簡稱 · ${item.source ? "原始計票表" : "公告彙整"} · ${item.kind === "local" ? "地方" : "全臺"}結果</span>
      ${link(item.report, "中選會結果表")}
      ${item.regionReport ? link(item.regionReport, item.regionReport.endsWith(".zip") ? "縣市明細 ZIP" : "縣市明細") : ""}
      <button type="button" data-rf-method>來源與分母</button>
    </div>`;
}

function methodology(item) {
  return `<h4>統計口徑</h4>
    <p>同意率與不同意率以有效票為分母。投票率以投票數（含無效票）除以投票權人數，複決採選舉人數。同意票占全體的比例包含未投票者在內。各地結果只描述當地票數，不另判定通過。</p>
    <p>依投票當年行政區和原表列名呈現，未作跨年地理對應。地方公投僅收錄原表與可核對的彙整表，未收錄不代表未舉行。</p>
    <h4>${item.source ? "原始檔案 · SHA-256" : "彙整資料"}</h4>
    ${
      item.source
        ? `<p translate="no">${esc(item.source)}</p>${Object.entries(
            item.sha256,
          )
            .map(
              ([key, hash]) =>
                `<p class="rf-hash">${esc(key)} <code>${esc(hash)}</code></p>`,
            )
            .join("")}`
        : "<p>本案採用中選會公開結果表，僅列出已核對的地區層級。</p>"
    }
    <p>${link(item.report, "投票結果表")}　${item.regionReport ? link(item.regionReport, "地區原表") : ""}</p>`;
}

function setup(dialog, data, ctx) {
  const $ = (selector) => dialog.querySelector(selector);
  // Use official numbers and local jurisdiction/year, never array offsets.
  const id = item => item.kind === "local" ? "local-" + year(item) + "-" + item.area + "-" + item.number : item.kind + "-" + item.number;
  const route = new URL(location.href).searchParams;
  const requested = route.get("ballot");
  let current = requested ? data.findIndex(d => id(d) === requested)
    : data.findIndex((d) => d.kind === "general" && d.number === 17);
  let county = null,
    geography = route.get("rf-view") === "map",
    difference = route.get("rf-view") === "gap",
    metric = Object.hasOwn(rates,route.get("rf-metric")) ? route.get("rf-metric") : "agree",
    sort = ["asc","source"].includes(route.get("rf-sort")) ? route.get("rf-sort") : "desc";
  if (data[current]?.kind==="local" && !route.has("rf-sort")) sort="source";
  const share = $("#rf-link");
  const feedback = $("#rf-message");
  let messageTimer;
  share.onclick = async () => {
    const item = data[current];
    if(!item)return;
    const target = new URL("explore/?referendum=1",document.baseURI);
    const q = target.searchParams;
    q.set("ballot",id(item));
    if (geography && item.regions.length === 22) q.set("rf-view","map");
    if (difference) q.set("rf-view","gap");
    if (county!==null) q.set("rf-county",item.regions[county].name);
    if (metric!=="agree") q.set("rf-metric",metric);
    if (sort!=="desc") q.set("rf-sort",sort);
    try {
      await navigator.clipboard.writeText(target.href);
      feedback.textContent="已複製";
      clearTimeout(messageTimer);
      messageTimer=setTimeout(()=>feedback.textContent="",2200);
    } catch {
      window.prompt("複製本案連結",target.href);
    }
  };
  const years = [...new Set(data.map(year))];
  $(".rf-body").innerHTML = `
    <div class="rf-list">
      <div class="rf-filters">
        <select aria-label="公投年份" id="rf-year"><option value="">全部年份</option>${years.map((y) => `<option value="${y}">${y} 年</option>`).join("")}</select>
        <select aria-label="投票類別" id="rf-kind"><option value="">全部類別</option>${Object.entries(
          labels,
        )
          .map(([k, v]) => `<option value="${k}">${v}</option>`)
          .join("")}</select>
      </div>
      <div class="rf-results" aria-label="查閱各案"></div>
    </div>
    <section class="rf-sheet" aria-label="投票結果">
      <div class="rf-summary"></div>
      <div class="rf-regions"></div>
      <div class="rf-source"></div>
    </section>`;
  const index = $("#rf-year"),
    type = $("#rf-kind"),
    results = $(".rf-results");
  const list = (initial = false) => {
    const matches = data
      .map((d, i) => ({ d, i }))
      .filter(
        ({ d }) =>
          (!index.value || index.value === year(d)) &&
          (!type.value || type.value === d.kind),
      );
    if (!initial && !matches.some(({ i }) => i === current)) current = matches[0]?.i ?? -1;
    let group = "";
    results.innerHTML =
      matches
        .map(({ d, i }) => {
          const heading = group === year(d) ? "" : `<h3>${year(d)}</h3>`;
          group = year(d);
          return `${heading}<button type="button" data-rf-id="${i}" aria-pressed="${i === current}">
        <span>${d.kind === "general" ? "第 " + d.number + " 案" : rowName(d)}</span>
        <strong>${esc(ballotTitle(d))}</strong>
        <span class="rf-mini" title="同意票占有效票 ${pct(agree(d.total))}" aria-hidden="true"><i style="width:${100 * agree(d.total)}%"></i></span></button>`;
        })
        .join("") ||
      '<p>該年份未收錄此類投票</p><button type="button" data-rf-reset>顯示全部</button>';
    results.scrollTop = 0;
    const selected = results.querySelector("[aria-pressed=true]");
    if (selected) selected.scrollIntoView({ block: "nearest" });
    county = null;
    if(initial && requested && current>=0){
      const row=data[current].regions.findIndex(d=>d.children && d.name===route.get("rf-county"));
      if(row>=0)county=row;
    }
    render();
  };

  function render() {
    const proposal = data[current],
      summary = $(".rf-summary"),
      source = $(".rf-source"),
      regions = $(".rf-regions");
    share.hidden = !proposal;
    feedback.textContent="";
    if (!proposal) {
      dialog.querySelector("#rf-download")?.remove();
      delete summary.dataset.ballot;
      summary.innerHTML = results.querySelector("[data-rf-id]") ?
        "<h3>未收錄此案，請從左側選擇投票案</h3>" : "<h3>無符合條件的投票案</h3>";
      source.replaceChildren();
      regions.replaceChildren();
      return;
    }
    if (dialog.open && dialog.classList.contains("atlas-history-page")) {
      const u=new URL(location.href);
      u.searchParams.set("ballot",id(proposal));
      u.searchParams.set("referendum","1");
      for(const k of ["rf-county","rf-view","rf-metric","rf-sort"])u.searchParams.delete(k);
      if(county!=null)u.searchParams.set("rf-county",proposal.regions[county].name);
      if(geography && proposal.regions.length===22)u.searchParams.set("rf-view","map");
      if(difference)u.searchParams.set("rf-view","gap");
      if(metric!=="agree")u.searchParams.set("rf-metric",metric);
      if(sort!=="desc")u.searchParams.set("rf-sort",sort);
      history.replaceState(null,"",u);
    }
    if(ctx){
      const download=dialog.querySelector("#rf-download")||document.createElement("button");
      download.id="rf-download";
      download.textContent="本案 CSV";
      download.onclick=()=>{
        const data=county===null?[{...proposal.total,name:rowName(proposal)},...proposal.regions]:proposal.regions[county].children;
        const title=ballotTitle(proposal);
        const voter = proposal.kind==="amendment" ? "選舉人" : "投票權人";
        const rate = n=>Number.isFinite(n)?n*100:null;
        ctx.csvTable(["日期","案別","範圍","同意","不同意","有效票","無效票",voter+"數","投票率 (%)","同意占有效票 (%)","同意占"+voter+" (%)","整案結果","來源"],
          data.map(r=>[proposal.date,ctx.editionText?.(title)||title,r.name,r.yes,r.no,num(r),r.invalid,r.eligible,rate(turnout(r)),rate(agree(r)),rate(electorate(r)),proposal.passed?"通過":"未通過",proposal.report]),id(proposal)+".csv");
      };
      share.before(download);
    }
    summary.dataset.ballot=id(proposal);
    summary.innerHTML = headline(proposal);
    source.innerHTML = sources(proposal);
    if (!proposal.regions.length) {
      regions.innerHTML =
        '<p class="rf-note">本案目前只收錄整體結果，尚無分區明細。</p>';
      return;
    }
    const level =
      proposal.kind === "local"
        ? "行政區"
        : county === null
          ? "縣市"
          : "鄉鎮市區";
    const rows =
      county === null ? proposal.regions : proposal.regions[county].children;
    const field = rates[metric];
    const canMap =
      county === null && proposal.kind !== "local" && rows.length === 22;
    const mapped = canMap && geography;
    const baseline = field(proposal.total);
    const scope = proposal.area;
    const delta = v => Number.isFinite(field(v)) && Number.isFinite(baseline) ? field(v) - baseline : NaN;
    const gap = matchMedia("(min-width:1024px)").matches && difference && Number.isFinite(baseline) && rows.length > 1;
    const extent = gap ? Math.max(.01, ...rows.map(delta).filter(Number.isFinite).map(Math.abs)) : 1;
    function reading(v) {
      const change = delta(v);
      if (!gap || !Number.isFinite(change)) return pct(field(v));
      return (change > 0 ? "+" : "") + (100 * change).toFixed(2);
    }
    function track(v) {
      if (!Number.isFinite(field(v))) return "";
      if (!gap) return '<i style="width:' + 100*field(v) + '%;' + (metric==="turnout"?"background:#567e9e":"") + '"></i>';
      const x = 50 * delta(v) / extent;
      return '<i style="margin-left:'+ (50+Math.min(0,x)) +'%;width:'+Math.abs(x)+'%;background:var('+(x<0?"--rf-no":"--rf-yes")+')"></i>';
    }
    const sorted = rows
      .map((v, i) => ({ v, i }))
      .sort(({ v: a }, { v: b }) =>
        sort === "source"
          ? 0
          : (field(a) - field(b)) * (sort === "asc" ? 1 : -1),
      );
    const units =
      metric === "turnout"
        ? [
            "投票數",
            proposal.kind === "amendment" ? "選舉人" : "投票權人",
            "無效票",
          ]
        : [
            "同意票",
            "不同意票",
            metric === "agree"
              ? "有效票"
              : proposal.kind === "amendment"
                ? "選舉人"
                : "投票權人",
          ];
    const column =
      metric === "electorate"
        ? "同意占比"
        : metric === "turnout"
          ? "投票率"
          : "同意率";
    regions.innerHTML = `<div class="rf-tools">
      ${county === null ? "" : `<button type="button" data-rf-back>← 縣市</button><b>${esc(proposal.regions[county].name)}</b>`}
      <b>${rows.length} ${level}</b>
      ${
        rows.length > 1
          ? `<div class="rf-switch" role="group" aria-label="地區檢視">
        <button type="button" data-rf-view="table" aria-pressed="${!mapped && !gap}">列表</button>
        ${Number.isFinite(baseline)?'<button class="rf-difference" type="button" data-rf-view="gap" aria-pressed="'+gap+'">與整體差</button>':""}
        ${canMap?'<button type="button" data-rf-view="map" aria-pressed="'+mapped+'">地圖</button>':""}
      </div>`
          : ""
      }
      ${rows[0].children ? "<span>選縣市查看鄉鎮市區</span>" : rows.length === 25 ? "<span>依投票當年區劃</span>" : ""}
      <select aria-label="地區比較指標" id="rf-metric">
        <option value="agree">同意票占有效票</option>
        <option value="turnout">投票率</option>
        <option value="electorate">同意票占${proposal.kind === "amendment" ? "選舉人" : "投票權人"}</option>
      </select>
      <select aria-label="地區排序" id="rf-sort"><option value="desc">由高到低</option><option value="asc">由低到高</option><option value="source">原表順序</option></select>
    </div>
    <div class="rf-columns">
      <span>${level}${rows[0].children ? " ›" : ""}</span>
      <span><i></i>${scope} ${pct(baseline)}${gap?" · 左低右高":""}</span>
      <span>${gap?"百分點差":column}</span>${units.map((unit) => `<span>${unit}</span>`).join("")}
    </div>
    <div class="rf-scroll" style="--rf-reference:${gap?50:100 * baseline}%">
      ${sorted
        .map(({ v, i }) => {
          const element = v.children ? "button" : "div";
          const values =
            metric === "turnout"
              ? [num(v) + v.invalid, v.eligible, v.invalid]
              : [v.yes, v.no, metric === "agree" ? num(v) : v.eligible];
          return `<${element} class="rf-row" data-rf-position="${i}"${v.children ? ` type="button" data-rf-county="${i}"` : ""}>
          <span>${esc(v.name)}${v.children ? " ›" : ""}</span>
          <span class="rf-track" title="${column} ${pct(field(v))}" aria-hidden="true">${track(v)}</span>
          <b>${reading(v)}</b>${values.map((x) => `<span>${count(x)}</span>`).join("")}
        </${element}>`;
        })
        .join("")}
    </div>`;
    $("#rf-metric").value = metric;
    $("#rf-sort").value = sort;
    if (mapped) {
      const plane = document.createElement("div");
      plane.className = "rf-plane";
      plane.innerHTML =
        '<div class="rf-map"><span role="status">載入縣市界…</span></div><div class="rf-linked"><div class="rf-inspect"></div></div>';
      plane.lastChild.append($(".rf-columns"), $(".rf-scroll"));
      regions.append(plane);
      const view = {
        rows,
        field,
        metric,
        baseline,
        pct,
        count,
        num,
        label: $("#rf-metric").selectedOptions[0].textContent,
        denominator: metric === "turnout" ? units[1] : units[2],
      };
      import("./referendum-map.js")
        .then(({ draw }) => draw(plane, view))
        .catch(() => {
          plane.querySelector(".rf-map").textContent =
            "縣市界無法對應，請切回列表。";
        });
    }
  }
  dialog.addEventListener("change", (e) => {
    if (e.target === index || e.target === type) return list();
    if (e.target.id === "rf-metric") metric = e.target.value;
    else if (e.target.id === "rf-sort") sort = e.target.value;
    else return;
    render();
    $("#" + e.target.id)?.focus({ preventScroll: true });
  });
  dialog.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const key = b.dataset;
    if ("rfReset" in key) {
      index.value = type.value = "";
      list();
      return;
    }
    if ("rfId" in key) {
      results
        .querySelector("[aria-pressed=true]")
        ?.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-pressed", "true");
      current = Number(key.rfId);
      sort=data[current].kind==="local"?"source":"desc";
      county = null;
    } else if ("rfView" in key) {
      geography = key.rfView === "map";
      difference = key.rfView === "gap";
    }
    else if ("rfCounty" in key) county = Number(key.rfCounty);
    else if ("rfBack" in key) county = null;
    else if ("rfMethod" in key) {
      const detail = $(".rf-method");
      detail.querySelector(".rf-method-text").innerHTML = methodology(
        data[current],
      );
      detail.showModal();
      return;
    } else return;
    render();
  });
  list(true);
}

export function openReferendum(show = dialog => dialog.showModal(),ctx) {
  let dialog = document.getElementById("referendum-dialog");
  if (dialog) {
    if (!dialog.open) show(dialog);
    return;
  }
  dialog = document.createElement("dialog");
  dialog.id = "referendum-dialog";
  dialog.setAttribute("aria-labelledby", "rf-heading");
  dialog.innerHTML = `<div class="rf-head">
    <h2 id="rf-heading">公投與複決</h2>
    <span id="rf-coverage"></span>
    <span id="rf-message" role="status"></span><button type="button" id="rf-link" hidden>複製本案連結</button>
    <form method="dialog"><button type="submit" aria-label="關閉公投與複決">關閉 ×</button></form>
    </div>
    <div class="rf-body"><p role="status">讀取投票結果…</p></div>
    <dialog class="rf-method" aria-label="來源與分母"><form method="dialog"><button type="submit">關閉 ×</button></form><div class="rf-method-text"></div></dialog>`;
  document.body.append(dialog);
  show(dialog);
  const load = async () => {
    try {
      const response = await fetch(
        new URL("referendum.json", document.baseURI),
      );
      if (!response.ok) throw Error(response.status);
      const data = await response.json();
      dialog.querySelector("#rf-coverage").textContent = Object.entries(labels)
        .map(
          ([kind, label]) =>
            label + " " + data.filter((r) => r.kind === kind).length + " 案",
        )
        .join("　");
      if (ctx?.electionIndex) {
        const dates = new Map((await ctx.electionIndex().catch(()=>[])).filter(r=>r.ballot).map(r=>[r.ballot,r.date]));
        for (const item of data) if (item.kind==="local" && item.date.length===4) {
          item.date = dates.get("local-"+item.date+"-"+item.area+"-"+item.number) || item.date;
        }
      }
      setup(dialog, data, ctx);
    } catch {
      const body = dialog.querySelector(".rf-body");
      body.innerHTML =
        '<p role="alert">投票資料未能載入。<button type="button">重新載入</button></p>';
      body.querySelector("button").onclick = load;
    }
  };
  return load();
}
function ballotTitle(item) {
  if (__ATLAS_MAINLAND__ && item.date === "2008-03-22" && [5, 6].includes(item.number))
    return "2008 年全台公投第 " + item.number + " 案";
  return item.title;
}
