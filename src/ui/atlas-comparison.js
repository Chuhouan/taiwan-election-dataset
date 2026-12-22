import { partyIcon } from "./party-emblems.js";
import { candidateMark } from "./elected-mark.js";
import { motionDuration } from "../core/motion.js";
import "../styles/v6-comparison.css";

const fields = {
  margin: ["前兩名差距", "個百分點", 1],
  votes: ["領先票數", "票", 1],
  share: ["第一名得票率", "%", -1],
  valid: ["有效票", "票", -1],
  turnout: ["投票率", "%", -1],
};
const num = Number.isFinite;
const sum = (rows, field) => rows.reduce((t, d) => t + d[field], 0);
const ratio = (a, b) => (num(a) && b > 0 ? (100 * a) / b : null);
const searchName = (s) =>
  s
    .toLowerCase()
    .replace(/[\s·]/g, "")
    .replaceAll("臺", "台")
    .replaceAll("区", "區")
    .replaceAll("县", "縣")
    .replaceAll("乡", "鄉")
    .replaceAll("镇", "鎮");
const muted = "#859aa5";

// Each category is a share of the same valid ballot. Never stack parties from
// distinct electoral contests as though they had run against one another.
function composition(ctx, rows) {
  const common = ctx.hasSharedBallot(),
    list = ctx.state.e.startsWith("partylist_");
  const shades = new Map();
  const colors = (p) => {
    const n = shades.get(p) || 0;
    shades.set(p, n + 1);
    const base = ctx.color(p);
    return n
      ? "color-mix(in srgb, " +
          base +
          " " +
          Math.max(25, 100 - 35 * n) +
          "%, white)"
      : base;
  };
  const legend = [];
  if (common) {
    const candidates = ctx.records["00000/000"].candidates;
    const visible = list ? candidates.slice(0, 3) : candidates;
    for (const c of visible)
      legend.push({
        name: list ? c.party : c.name,
        color: colors(c.party),
        party: c.party,
      });
    if (visible.length < candidates.length)
      legend.push({ name: "其他政黨", color: muted });
    for (const d of rows) {
      d.strips = visible.map((c, i) => ({
        color: legend[i].color,
        name: c.name,
        value: ctx.shareOf(d.r, c.name),
      }));
      if (visible.length < candidates.length) {
        const remaining = d.r.candidates.filter(
          (c) => !visible.some((v) => v.name === c.name),
        );
        d.strips.push({
          color: muted,
          name: "其他政黨",
          value: ratio(sum(remaining, "votes"), d.valid),
        });
      }
    }
  } else {
    const parties = new Map();
    for (const d of rows) {
      const p = d.r.candidates[0].party;
      parties.set(p, (parties.get(p) || 0) + 1);
      d.strips = d.r.candidates
        .slice(0, 2)
        .map((c) => ({
          color: ctx.color(c.party),
          name: c.name,
          value: ratio(c.votes, d.valid),
        }));
      if (d.r.candidates.length > 2)
        d.strips.push({
          color: muted,
          name: "其他候選人",
          value: ratio(sum(d.r.candidates.slice(2), "votes"), d.valid),
        });
    }
    for (const [p, n] of [...parties].sort((a, b) => b[1] - a[1]))
      legend.push({ color: ctx.color(p), name: p + " " + n, party: p });
  }
  return legend;
}

export function installAtlasComparison(ctx) {
  const old = ctx.$(".reading-page");
  if (!old || document.getElementById("atlas-comparison")) return;
  const root = document.createElement("section");
  root.id = "atlas-comparison";
  root.setAttribute("aria-labelledby", "ac-heading");
  old.before(root);
  const $ = (sel) => root.querySelector(sel);
  const { fmt, pct, esc } = ctx;
  const label = (key) => fields[key][0];
  root.innerHTML = `
    <div class="ac-frame">
      <div class="ac-title">
        <div><h1 id="ac-heading">地區對照</h1><span id="ac-election"></span></div>
        <div class="ac-top">
          <small id="ac-local-count" aria-live="polite"></small><label class="ac-search">
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8.5" cy="8.5" r="6.2"/><path d="M13 13l5 5"/></svg>
            <input id="ac-query" maxlength="100" type="search" aria-label="在本表中尋找地區" placeholder="搜尋表內地區" autocomplete="off">
          </label>
          <button type="button" id="ac-contribution" hidden>票源與貢獻</button>
          <button type="button" id="ac-csv">下載表格 CSV</button>
          <button type="button" id="ac-back">返回圖表 <span aria-hidden="true">↗</span></button>
        </div>
      </div>
      <div class="ac-body">
        <div class="ac-lab">
          <div class="ac-line">
            <label for="ac-field">地區分布</label>
            <select id="ac-field">${Object.keys(fields)
              .map((k) => '<option value="' + k + '">' + label(k) + "</option>")
              .join("")}</select>
          </div>
          <div id="ac-pop"></div>
          <div id="ac-hist" role="group" aria-label="地區分布區間"></div>
          <div id="ac-ends"></div>
          <div id="ac-bin-note"></div>
          <div id="ac-current"></div>
        </div>
        <div class="ac-ledger">
          <div class="ac-stick">
            <div class="ac-tools">
              <div id="ac-legend"></div>
              <span id="ac-total" aria-live="polite"></span>
            </div>
            <div class="ac-line ac-note">
              <div class="ac-lens"><select id="ac-subject" aria-label="得票率對照對象" hidden></select><span id="ac-key"></span></div>
              <div class="ac-line"><button type="button" id="ac-reset">重設</button><button type="button" id="ac-locate">定位所選地區</button></div>
            </div>
            <div id="ac-cols" class="ac-cols"></div>
          </div>
          <div id="ac-rows"></div>
          <div id="ac-notes"></div>
        </div>
      </div>
    </div>`;
  const hist = $("#ac-hist"),
    query = $("#ac-query"),
    field = $("#ac-field"),
    list = $("#ac-rows"),
    summary = $("#ac-current"),
    locate = $("#ac-locate"),
    note = $("#ac-bin-note"),
    reset = $("#ac-reset"), subject = $("#ac-subject");
  let reference = null, basis = "", limit = 1, subjectName = "";
  function chooseSeries() {
    const national = ctx.records["00000/000"];
    const candidate = subject.value ? national?.candidates.find(c=>c.name===subject.value) : null;
    reference = candidate ? ctx.shareOf(national,candidate.name) : null;
    subjectName = candidate ? (ctx.state.e.startsWith("partylist_") ? candidate.party : candidate.name) : "";
    for(const d of rows){
      d.el=null;
      const share = candidate ? ctx.shareOf(d.r,candidate.name) : null;
      d.deviation = num(reference)&&num(share) ? share-reference : null;
    }
    limit = Math.max(1, ...rows.map(d=>Math.abs(d.deviation||0)));
    $("#ac-key").textContent = candidate ? "本地 − 全臺 " + pct(reference) + "（個百分點）" : basis;
    $("#ac-legend").hidden = !!candidate;
    $("#ac-legend").style.display = candidate ? "none" : "";
    $(".ac-tools").classList.toggle("relative-mode",!!candidate);
    root.classList.toggle("ac-relative",!!candidate);
  }
  subject.onchange = () => {
    chooseSeries();
    column=subject.value?"deviation":"margin";
    order=subject.value?-1:1;
    drawRows();
  };
  let source = "",
    scope = "",
    rows = [],
    shown = [],
    bins = [],
    unit = "",
    column = "margin",
    order = 1,
    bucket = -1,
    peer = "",
    metric = "margin",
    focused = "",
    idle = "",
    hot = "",
    range = "",
    preview = -1;
  let rowMap = new Map();
  const part = (key, v) =>
    !num(v)
      ? "—"
      : fields[key][1] === "票"
        ? fmt(v)
        : key === "margin"
          ? v.toFixed(2)
          : pct(v);
  $("#ac-csv").onclick = () => {
    const columns = ["地區代碼", "地區", "第一名", "政黨", "第一名票數", "有效票", "得票率 (%)", "差距 (個百分點)", "領先票數", "投票率 (%)"];
    const data = shown.map(d => [
      d.key, d.name, d.r.candidates[0].name, d.r.candidates[0].party,
      d.r.candidates[0].votes, d.valid, d.share, d.margin, d.votes, d.turnout,
    ]);
    ctx.csvTable(columns, data, ctx.state.e + "-地區對照.csv");
  };
  const selected = () => rowMap.get(ctx.state.key);
  const current = () => rowMap.get(hot) || selected() || shown[0];
  const boundary = (n) =>
    n.toLocaleString("zh-TW", { maximumSignificantDigits: 7 });
  const rangeLabel = (bin) =>
    boundary(bin.lo) +
    " 至 " +
    (bin.last ? "" : "未滿 ") +
    boundary(bin.hi) +
    " " +
    fields[metric][1];
  const normalize = (s) => searchName(ctx.normalizeSearchText?.(s) || s);
  const reduceMotion = () => !motionDuration();
  const visible = () => document.body.dataset.atlasView === "compare";
  // Table controls narrow the list only. They never change the analysis scope.
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.height)
      root.style.setProperty(
        "--atlas-compare-top",
        Math.ceil(entry.target.getBoundingClientRect().height) + "px",
      );
  }).observe($(".ac-title"));
  let pending;
  ctx.restoreLedger = (route) => {
    pending = route;
  };
  ctx.serializeLedger = (p) => {
    if (subject.value) p.set("ac-subject",subject.value);
    if (metric !== "margin") p.set("ac-m", metric);
    if (column !== "margin") p.set("ac-sort", column);
    if (order === -1) p.set("ac-dir", "desc");
    if (query.value) p.set("ac-q", query.value);
    if (peer) p.set("ac-ref", peer);
    if (bucket !== -1) p.set("ac-bin", String(bucket));
  };
  for (const type of ["input", "change", "click"])
    root.addEventListener(type, () => {
      if (visible()) ctx.updateHash();
    });
  const tinted = (p) =>
    '<i class="ac-swatch" style="--tone:' + p.color + '"></i>';
  function orderBy(a, b, k = column) {
    if (k === "place") return order * a.name.localeCompare(b.name, "zh-Hant");
    const x = a[k],
      y = b[k];
    if (!num(x) || !num(y)) return Number(num(y)) - Number(num(x));
    return order * (x - y) || a.key.localeCompare(b.key);
  }
  function prepareHistogram() {
    const values = rows.map((r) => r[metric]).filter(num);
    bins = [];
    hist.replaceChildren();
    $("#ac-ends").replaceChildren();
    const missing = rows.length - values.length;
    $("#ac-pop").textContent =
      range +
      " · " +
      values.length +
      " " +
      unit +
      " · 每地等權" +
      (missing ? " · 缺值 " + missing : "");
    hist.hidden = !values.length;
    for (const d of rows) d.bin = -1;
    if (!values.length) {
      idle = rows.length
        ? "此屆缺少" + label(metric) + "，不以零計。"
        : "目前分析範圍沒有符合地區。";
      return;
    }
    const maximum = Math.max(...values);
    const votes = fields[metric][1] === "票";
    const minimum =
      metric === "turnout" || metric === "share" ? Math.min(...values) : 0;
    const domain = ctx.d3
      .scaleLinear()
      .domain([
        Math.max(0, minimum === maximum ? minimum - 1 : minimum),
        maximum === 0 ? (votes ? 5 : 1) : maximum,
      ])
      .nice(7);
    // Equal-width bins with a closed upper edge for the last interval only.
    let [lo, hi] = domain.domain();
    if (votes) {
      lo = Math.floor(lo);
      hi = Math.ceil(hi);
    }
    const count = Math.max(1, Math.min(10, domain.ticks(7).length - 1));
    const step = votes
      ? Math.max(1, Math.ceil((hi - lo) / count))
      : (hi - lo) / count;
    const end = votes ? lo + step * count : hi;
    bins = Array.from({ length: count }, (_, i) => ({
      lo: lo + i * step,
      hi: i + 1 === count ? end : lo + (i + 1) * step,
      last: i + 1 === count,
      items: [],
    }));
    // Use original, unrounded values for membership and ranking.
    for (const d of rows) {
      d.bin = num(d[metric])
        ? bins.findIndex((b) => d[metric] < b.hi || b.last)
        : -1;
      if (d.bin >= 0) bins[d.bin].items.push(d);
    }
    const peak = Math.max(...bins.map((b) => b.items.length));
    hist.innerHTML = bins
      .map((b, i) => {
        const name = rangeLabel(b) + " · " + b.items.length + " " + unit;
        const counts = new Map();
        for(const d of b.items){
          const party=d.r.candidates[0].party;
          counts.set(party,(counts.get(party)||0)+1);
        }
        b.parties=[...counts].sort(([a],[b])=>ctx.d3.ascending(a,b));
        const stacks=b.parties.map(([p,n])=>'<b aria-hidden="true" style="flex:'+n+';--tone:'+ctx.color(p)+'"></b>').join("");
        return (
          '<button type="button" data-bin="' +
          i +
          '" aria-pressed="false" aria-label="' +
          name +
          '" ' +
          (b.items.length ? "" : "disabled") +
          "><span>" +
          b.items.length +
          '</span><i style="--height:' +
          b.items.length / peak +
          '">'+stacks+'</i></button>'
        );
      })
      .join("");
    const edges = [...bins.map((b) => b.lo), end];
    const every =
      (end > 1000 || edges.some((v) => !Number.isInteger(v))) &&
      edges.length > 6
        ? 2
        : 1;
    $("#ac-ends").innerHTML = edges
      .map((v, i) =>
        i === count || (!(i % every) && (i < count - 1 || every === 1))
          ? '<span style="left:' +
            (100 * i) / count +
            '%">' +
            (Math.abs(v) >= 10000 ? boundary(v / 10000) + "萬" : boundary(v)) +
            "</span>"
          : "",
      )
      .join("");
    idle =
      "橫軸 " +
      label(metric) +
      "（" +
      fields[metric][1] +
      "） · 柱色為第一名政黨";
  }
  function showBin(i) {
    preview = i;
    const b = bins[i] || bins[bucket];
    for (const el of hist.children) {
      el.classList.toggle("ac-hot", +el.dataset.bin === i);
      el.setAttribute(
        "aria-pressed",
        +el.dataset.bin === bucket ? "true" : "false",
      );
    }
    if (b) {
      const counts = b.parties.map(([p, n]) => p + " " + n).join("、");
      note.textContent =
        rangeLabel(b) + " · " + b.items.length + " " + unit + "　" + counts;
      note.title = note.textContent;
    } else {
      note.textContent = idle;
      note.removeAttribute("title");
    }
  }
  function drawHead() {
    const cols = [
      ["place", "地區"],
      subject.value ? ["deviation", "相對全臺（百分點）"] : ["share", "最高得票率"],
      ["margin", "勝差（百分點）"],
      ["votes", "票數差"],
      ["valid", "有效票"],
      ["turnout", "投票率"],
    ];
    $("#ac-cols").innerHTML =
      "<span>序</span>" +
      cols
        .map(([id, text]) => {
          const active = column === id;
          const disabled =
            id === "turnout" && !rows.some((d) => num(d.turnout));
          const suffix = active
            ? order === 1
              ? "，由小到大"
              : "，由大到小"
            : "";
          return (
            '<button type="button" data-col="' +
            id +
            '" aria-label="' +
            text +
            suffix +
            '，點選排序" aria-pressed="' +
            active +
            '" ' +
            (disabled ? "disabled" : "") +
            ">" +
            text +
            '<i aria-hidden="true">' +
            (active ? (order === 1 ? "↑" : "↓") : "↕") +
            "</i></button>"
          );
        })
        .join("");
  }
  function makeRow(d) {
    const el = document.createElement("button");
    el.className = "ac-row";
    el.type = "button";
    el.dataset.acRow = d.key;
    const winner = d.r.candidates[0];
    const strip = d.strips
      .map(
        (c) =>
          '<i style="--tone:' +
          c.color +
          ";flex:" +
          Math.max(0, c.value || 0) +
          '"></i>',
      )
      .join("");
    const title = d.strips
      .map((c) => esc(c.name) + " " + pct(c.value))
      .join(" · ");
    const name = esc(d.name),
      primary = ctx.state.e.startsWith("partylist_")
        ? winner.party
        : winner.name;
    el.innerHTML =
      '<span class="ac-seq"></span><span class="ac-name"><b>' +
      name +
      "</b><small>" +
      partyIcon(winner.party, ctx.state.e) +
      esc(primary) +
      "</small></span>" +
      '<span class="ac-composition"><span class="ac-strip" aria-label="' +
      title +
      '">' +
      strip +
      "</span><span>" +
      pct(d.share) +
      "</span></span>" +
      ["margin", "votes", "valid", "turnout"]
        .map(
          (k) =>
            '<span class="ac-figure" data-value="' +
            k +
            '">' +
            part(k, d[k]) +
            "</span>",
        )
        .join("");
    if (subjectName) {
      const delta=d.deviation;
      const display=num(delta) ? ctx.sign(delta) : "—";
      const scale=num(delta) ? Math.abs(delta)/limit*50 : 0;
      const offset=num(delta)&&delta<0?50-scale:50;
      const line=el.querySelector(".ac-composition");
      line.innerHTML='<span class="ac-range"><i style="left:'+offset+'%;width:'+scale+'%"></i></span><span>'+display+'</span>';
      line.classList.toggle("below-base",delta<0);
      line.title=subjectName + (num(delta) ? " "+pct(ctx.shareOf(d.r,subject.value))+" · 相對全臺 "+display+" 個百分點" : " · 缺資料");
    }
    el.setAttribute(
      "aria-label",
      d.name +
        " · " +
        primary +
        " " +
        pct(d.share) +
        " · 前兩名差距 " +
        part("margin", d.margin) +
        " 個百分點 · 有效票 " +
        fmt(d.valid) +
        (subjectName?" · "+el.querySelector(".ac-composition").title:"") +
        " · 點選固定",
    );
    return el;
  }
  function drawRows(animate = false) {
    const needle = normalize(query.value.trim());
    shown = rows
      .filter(
        (d) =>
          (bucket === -1 || d.bin === bucket) &&
          (!needle || normalize(d.name).includes(needle)),
      )
      .sort(orderBy);
    $("#ac-total").textContent =
      "表內 " + shown.length + "／" + rows.length + " " + unit;
    $("#ac-csv").disabled = !shown.length;
    reset.disabled =
      !query.value &&
      bucket === -1 &&
      column === "margin" &&
      order === 1 &&
      metric === "margin" && !subject.value &&
      !peer;
    // Do not retain detached translations when rows reappear after a language switch.
    const present = new Set(shown);
    for (const d of rows) if (!present.has(d)) d.el = null;
    const was =
      animate && !reduceMotion()
        ? new Map(
            shown
              .filter((d) => d.el?.isConnected)
              .map((d) => [d.key, d.el.getBoundingClientRect().top]),
          )
        : null;
    for (const a of list.getAnimations({ subtree: true }))
      if (a.id === "ac-change") a.cancel();
    const fragment = document.createDocumentFragment();
    for (const [i, d] of shown.entries()) {
      d.el ??= makeRow(d);
      const seq = d.el.firstElementChild;
      const text = String(i + 1).padStart(2, "0");
      if (seq.textContent !== text) seq.textContent = text;
      fragment.append(d.el);
    }
    if (!shown.length) {
      const empty = document.createElement("p");
      empty.className = "ac-empty";
      empty.textContent = rows.length
        ? "本表無符合地區。請調整區間或搜尋名稱。"
        : "沒有符合目前分析條件的地區。";
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = rows.length ? "顯示全部列" : "返回調整條件";
      button.onclick = () =>
        rows.length ? clearLocal() : ctx.setAtlasView("plot");
      empty.append(button);
      fragment.append(empty);
    }
    $('label[for="ac-field"]').textContent="範圍內 "+rows.length+" "+unit+" 分布";
    $("#ac-local-count").textContent=shown.length===rows.length?"":"僅本表 "+shown.length+" / "+rows.length;
    list.replaceChildren(fragment);
    if (was?.size) {
      const moves = shown.map((d) => [
        d,
        was.get(d.key),
        d.el.getBoundingClientRect().top,
      ]);
      for (const [d, from, to] of moves) {
        if (
          num(from) &&
          from !== to &&
          ((from > -70 && from < innerHeight) || (to > -70 && to < innerHeight))
        )
          d.el.animate(
            [
              {
                transform:
                  "translateY(" +
                  Math.max(-innerHeight, Math.min(innerHeight, from - to)) +
                  "px)",
              },
              { transform: "none" },
            ],
            {
              id: "ac-change",
              duration: 330,
              easing: "cubic-bezier(.22,.64,.26,1)",
            },
          );
      }
    }
    drawHead();
    updatePin();
  }

  function updatePin() {
    const pin = selected();
    if (focused !== pin?.key) {
      rowMap.get(focused)?.el?.removeAttribute("aria-pressed");
      focused = pin?.key || "";
    }
    pin?.el?.setAttribute("aria-pressed", "true");
    locate.disabled = !pin;
    locate.textContent = pin
      ? shown.includes(pin)
        ? "定位 " + pin.name
        : "恢復並定位 " + pin.name
      : "點列固定地區";
    hot = "";
    for (const el of list.querySelectorAll(".ac-match"))
      el.classList.remove("ac-match");
    read();
  }

  function read() {
    const d = current(),
      pin = selected(),
      ref = rowMap.get(peer);
    showBin(hot ? (d?.bin ?? -1) : bucket);
    if (!d) {
      summary.innerHTML = "";
      return;
    }
    const lead = part("votes", d.votes);
    const status =
      hot && d !== pin
        ? "游標預覽"
        : d === pin
          ? shown.includes(d)
            ? "固定查看"
            : "固定 · 表外"
          : "首列";
    const common = ctx.hasSharedBallot(),
      same = ref && (common || (!ctx.isLeg() && ref.r.county === d.r.county));
    const national = common && ctx.records["00000/000"];
    const refName = ref?.name || (common ? "全臺" : "");
    const shareRows = d.r.candidates
      .map((c) => {
        const value = ratio(c.votes, d.valid);
        const base = same
          ? ctx.shareOf(ref.r, c.name)
          : !ref && common
            ? ctx.shareOf(national, c.name)
            : null;
        const delta = num(base)
          ? "<small>" + ctx.sign(value - base) + "</small>"
          : "";
        return (
          '<div class="ac-person"><span>' +
          partyIcon(c.party, ctx.state.e) +
          esc(c.name) + candidateMark(ctx, d.r, c) +
          "</span><span>" +
          fmt(c.votes) +
          "</span><b>" +
          pct(value) +
          "</b>" +
          delta +
          "</div>"
        );
      })
      .join("");
    const benchmark = same || (!ref && common);
    const title = ctx.state.e.startsWith("partylist_") ? "政黨" : "候選人";
    let comparison = "";
    if (ref) {
      const delta =
        num(d.margin) && num(ref.margin)
          ? ctx.sign(d.margin - ref.margin) + " 個百分點"
          : "—";
      comparison =
        '<div class="ac-peer">與 ' +
        esc(refName) +
        " 相比　勝差 " +
        delta +
        '<button type="button" data-unpin aria-label="取消對照基準">×</button></div>';
    }
    const contact = ref
      ? '<button type="button" data-unpin>取消基準</button>'
      : '<button type="button" data-reference="' +
        d.key +
        '">設為對照基準</button>';
    summary.innerHTML =
      '<div class="ac-line"><strong>' +
      esc(d.name) +
      "</strong><small>" +
      status +
      "</small></div>" +
      '<div class="ac-lead"><b>' +
      lead +
      "</b> 票<span>前兩名差距　" +
      part("margin", d.margin) +
      " 個百分點</span></div>" +
      comparison +
      '<div class="ac-values" data-ref="' +
      !!benchmark +
      '"><div class="ac-person ac-head"><span>' +
      title +
      "</span><span>得票數</span><span>得票率</span>" +
      (benchmark ? "<span>差值</span>" : "") +
      '</div><div class="ac-names">' +
      shareRows +
      "</div></div>" +
      '<div class="ac-line ac-guide"><small>' +
      (benchmark
        ? "差值為本地減" + esc(refName) + "（百分點）"
        : "各地選票獨立，不跨選區合算") +
      "</small>" +
      contact +
      "</div>";
    if (d.r.candidates.length > 3)
      summary.querySelector(".ac-names").setAttribute("tabindex", "0");
  }

  function clearLocal() {
    if(subject.value){subject.value="";chooseSeries()}
    query.value = "";
    bucket = -1;
    order = 1;
    column = metric = field.value = "margin";
    peer = "";
    prepareHistogram();
    drawRows();
  }
  function seek() {
    const d = selected();
    if (!d) return;
    if (!shown.includes(d)) {
      query.value = "";
      bucket = -1;
      drawRows();
    }
    const box = d.el.getBoundingClientRect();
    if (
      box.top < $(".ac-stick").getBoundingClientRect().bottom ||
      box.bottom > innerHeight - 10
    )
      d.el.scrollIntoView({
        block: "center",
        behavior: reduceMotion() ? "instant" : "smooth",
      });
  }
  ctx.locateAtlasComparison = (mode) =>
    requestAnimationFrame(() => {
      if (!visible()) return;
      if (mode === "rank") clearLocal();
      seek();
      ctx.updateHash();
    });
  locate.onclick = seek;
  reset.onclick = clearLocal;
  $("#ac-contribution").onclick = () => ctx.$("#contribution-open").click();
  $("#ac-back").onclick = () => ctx.setAtlasView("plot");
  query.oninput = () => drawRows();
  field.onchange = () => {
    column = metric = field.value;
    if(subject.value && column==="share")column="deviation";
    order = fields[metric][2];
    bucket = -1;
    prepareHistogram();
    drawRows(true);
  };
  $("#ac-cols").onclick = (ev) => {
    const el = ev.target.closest("[data-col]");
    if (!el) return;
    const col = el.dataset.col;
    order = col === column ? -order : col==="deviation" ? -1 : fields[col]?.[2] || 1;
    column = col;
    drawRows(true);
  };
  const highlight = (i) => {
    if (i === preview) return;
    showBin(i);
    for (const d of shown)
      d.el.classList.toggle("ac-match", i === d.bin && i !== -1);
  };
  hist.onpointerover = (ev) => {
    const el = ev.target.closest("[data-bin]");
    if (el) highlight(+el.dataset.bin);
  };
  hist.onpointerleave = () => highlight(-1);
  hist.onclick = (ev) => {
    const el = ev.target.closest("[data-bin]");
    if (!el) return;
    highlight(-1);
    bucket = +el.dataset.bin === bucket ? -1 : +el.dataset.bin;
    drawRows();
    if ($(".ac-body").getBoundingClientRect().top < 0)
      $(".ac-body").scrollIntoView({ block: "start" });
  };
  list.onpointerover = (ev) => {
    const el = ev.target.closest("[data-ac-row]");
    if (!el || hot === el.dataset.acRow) return;
    hot = el.dataset.acRow;
    read();
  };
  list.onpointerleave = () => {
    if (hot) {
      hot = "";
      read();
    }
  };
  list.onclick = (ev) => {
    const el = ev.target.closest("[data-ac-row]");
    if (!el) return;
    ctx.selectRegion(el.dataset.acRow, false);
  };
  summary.onclick = (ev) => {
    const el = ev.target.closest("button");
    if (!el) return;
    peer = el.dataset.reference || "";
    reset.disabled = false;
    read();
  };
  ctx.renderAtlasComparison = () => {
    if (!visible() || !ctx.data || !ctx.records) return;
    const rs = ctx.scoped();
    const { e, county, level } = ctx.state;
    $("#ac-contribution").hidden = e !== "president";
    const next = [
      e,
      ctx.colorMode,
      county,
      level,
      ctx.filterActive,
      ctx.state.brushed.length,
      ...rs.map(ctx.keyOf),
    ].join("|");
    if (next === scope && !pending) {
      updatePin();
      return;
    }
    scope = next;
    focused = "";
    hot = "";
    bucket = -1;
    query.value = "";
    peer = "";
    const common = ctx.hasSharedBallot(),
      cfg = ctx.CFG[e];
    if (source !== e) {
      subject.value="";
      source = e;
      order = 1;
      metric = field.value = column = "margin";
    }
    rows = rs.map((r) => {
      const valid = r.total,
        a = r.candidates[0],
        b = r.candidates[1];
      return {
        key: ctx.keyOf(r),
        name: ctx.areaName(r, true),
        r,
        valid,
        votes: b ? a.votes - b.votes : null,
        margin: b ? ctx.marginOf(r) : null,
        share: ratio(a.votes, valid),
        turnout: ctx.turnoutOf(r),
      };
    });
    rowMap = new Map(rows.map((d) => [d.key, d]));
    unit = ctx.isLeg()
      ? "選區"
      : (rs[0] ? rs[0].town !== "000" : county || level === "town")
        ? "鄉鎮市區"
        : "縣市";
    range =
      (ctx.data.counties[county] || "全臺") +
      (ctx.filterActive || ctx.state.brushed.length ? " · 已篩選" : "");
    $("#ac-heading").textContent = unit + "對照";
    $("#ac-election").textContent = cfg.year + " · " + cfg.title;
    const party = e.startsWith("partylist_");
    const legend = composition(ctx, rows);
    $("#ac-legend").innerHTML =
      (common ? "" : "<span>領先地區數</span>") +
      legend
        .map(
          (p) =>
            "<span>" +
            tinted(p) +
            partyIcon(p.party, e) +
            esc(p.name) +
            "</span>",
        )
        .join("");
    basis = common
      ? "每列合計 100%"
      : "得票結構由左至右依次為當地前兩名與其餘合計";
    const previous = pending?.get("ac-subject") ?? subject.value;
    subject.hidden = !common;
    subject.replaceChildren(new Option(party?"政黨得票結構":"候選人得票結構",""));
    if(common) for(const c of ctx.records["00000/000"].candidates)
      subject.add(new Option((party ? c.party : c.name) + " · 相對全臺", c.name));
    if(previous && Array.from(subject.options).some(o=>o.value===previous))subject.value=previous;
    chooseSeries();
    if (pending) {
      const valid = (key) => Object.hasOwn(fields, key);
      const m = pending.get("ac-m"),
        sort = pending.get("ac-sort"),
        key = pending.get("ac-ref");
      metric = field.value = valid(m) ? m : "margin";
      column = sort === "place" || valid(sort) || (subject.value && sort==="deviation") ? sort : "margin";
      order = pending.get("ac-dir") === "desc" ? -1 : 1;
      query.value = (pending.get("ac-q") || "").slice(0, 100);
      peer = rowMap.has(key) ? key : "";
    }
    if(subject.value && column==="share")column="deviation";
    if(!subject.value && column==="deviation")column="margin";
    const available = rows.some((d) => num(d.turnout));
    field.querySelector('[value="turnout"]').disabled = !available;
    if (!available && (metric === "turnout" || column === "turnout")) {
      column = metric = field.value = "margin";
      order = 1;
    }
    $("#ac-notes").textContent =
      "資料來源　中央選舉委員會　·　前兩名票差除以當地有效票，再乘 100 為百分點差。點選區間與搜尋僅限制本表。" +
      (party ? "政黨票領先地區數與分配席次不同。" : "") +
      (e === "partylist_2008" ? "缺少選舉人數與投票數，投票率不計。" : "") +
      (e === "mayor_2022" ? "嘉義市採 12 月 18 日重行選舉；其餘地區採 11 月 26 日。" : "") +
      (cfg.history ? "歷屆資料按現行地區對應，僅供同屆比較。" : "");
    prepareHistogram();
    if (pending?.has("ac-bin")) {
      const i = Number(pending.get("ac-bin"));
      if (Number.isInteger(i) && bins[i]) bucket = i;
    }
    pending = null;
    drawRows();
  };
}
