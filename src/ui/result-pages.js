import {candidatePortrait} from "./candidate-portraits.js";
import { partyIcon } from "./party-emblems.js";
import { electedMark } from "./elected-mark.js";
import { locationAliases } from "../data/election-workbench.js";
import { pollURL } from "./election-entry.js";
import "../styles/result-pages.css";
import { chamberFamily, jurisdiction } from "../data/chambers.js";

const num = (n) => (Number.isFinite(n) ? n.toLocaleString("en-US") : "待核");
const pct = (a, b) =>
  b && Number.isFinite(a) ? ((100 * a) / b).toFixed(2) + "%" : "—";
const unit = (a, b) =>
  b && Number.isFinite(a) ? Math.min(100, (100 * a) / b) + "%" : "0%";
const winners = (r) => r.candidates.filter((c) => c.elected);
const votes = (r) =>
  [...r.candidates].sort((a, b) => (b.votes ?? -1) - (a.votes ?? -1));
const fact = (label, value) =>
  "<div><small>" + label + "</small><strong>" + value + "</strong></div>";
const short = (p) =>
  ({
    無: "無黨籍",
    連署: "無黨籍",
    中國國民黨: "國民黨",
    民主進步黨: "民進黨",
    台灣民眾黨: "民眾黨",
    臺灣民眾黨: "民眾黨",
    無黨籍及未經政黨推薦: "無黨籍",
  })[p] ||
  p ||
  "未列黨籍";

// Only offer a return link where the matching office and jurisdiction are in the register.
function previousElection(index, e) {
  if (e.kind !== "補選") return;
  const name = e.name;
  const office = /立法委員/.test(name)
    ? /^(立法委員（區域）|第六次增額立法委員)$/
    : /國大/.test(name)
      ? /^(國大代表（區域）|第二屆國民大會代表)$/
      : /省議員/.test(name)
        ? /平地/.test(name)
          ? /省議員.*南區/
          : /省議員（區域）/
        : /區長/.test(name)
          ? /^原住民區長$/
          : /議員/.test(name)
            ? /原住民/.test(name)
              ? /市議員（原住民）/
              : /^(直轄市議員|縣市議員)(（區域）)?$/
            : /[縣市]長/.test(name)
              ? /^(直轄市長及縣市長|直轄市長|縣市長)$/
              : null;
  if (!office) return;
  return index.find(
    (r) =>
      r.kind === "改選" &&
      r.date < e.date &&
      office.test(r.name) &&
      e.workbench.areas.every((a) => r.workbench.areas.includes(a)) &&
      Number(e.date.slice(0, 4)) - Number(r.date.slice(0, 4)) <= 6,
  );
}

export function renderResults(
  ctx,
  page,
  { entry: e, index, type, rows, q, part, canMap },
) {
  const esc = (s) => ctx.esc(String(s ?? ""));
  const link = (r, label, params) =>
    '<a href="' + esc(pollURL(r, params)) + '">' + esc(label) + " ↗</a>";
  const color = (p) => ctx.color(short(p));
  const party = (p) => partyIcon(short(p), ctx.state.e) + esc(short(p));
  const $ = (s) => page.querySelector(s);
  if (!e) {
    document.title = "選舉索引｜臺灣選舉觀測";
    page.innerHTML =
      "<h1>此項目未列入目前收錄範圍</h1><button>查找其他選舉</button>";
    $("button").onclick = () => ctx.$(".election-lookup").click();
    return;
  }
  const family=chamberFamily(e);
  if(family && q.get("chamber")==="1") {
    return import("./chamber-page.js").then(m=>m.renderChamber(ctx,page,{entry:e,index,rows,q}));
  }
  const title = e.workbench.title;
  page.dataset.presentation = type;
  const area = q.get("election-region");
  for (const row of rows) {
    if (
      row.issues?.length &&
      row.valid !== row.candidates.reduce((s, c) => s + c.votes, 0)
    )
      row.partial = true;
  }
  const inconsistent = rows.filter((r) => r.partial && r.issues?.length).length;
  const baseLink = canMap
    ? link(e, type === "party" ? "地區得票率" : "選舉版圖", {
        atlas: 1,
        chart: "map",
        ...(area ? { "election-region": area } : {}),
      })
    : "";
  const parent = index.find(
    (r) => r.workbench.election && r.workbench.election === e.workbench.parent,
  );
  const previous = previousElection(index, e);
  const about = new URL("about/", document.baseURI);
  about.searchParams.set("register", e.id);
  const siblings = index.filter(
    (r) =>
      r !== e &&
      e.kind === "改選" &&
      r.date === e.date &&
      r.workbench.type === e.workbench.type,
  );
  const sources = [
    ...new Map(
      [
        e,
        ...(e.parts || []),
        ...rows.flatMap((r) => (r.repeat ? [r.repeat] : [])),
      ].flatMap((r) => [
        [r.source, r.name],
        ...(r.extra ? [[r.extra, r.extraLabel || "補充來源"]] : []),
        ...(r.references || []),
      ]),
    ).entries(),
  ].filter(([url]) => /^https?:\/\//.test(url));
  document.title = e.date + " · " + title + "｜臺灣選舉觀測";
  page.innerHTML =
    '<header class="poll-mast"><div><time>' +
    esc(e.date.replaceAll("-", " / ")) +
    "</time><h1>" +
    esc(title) +
    "</h1></div><nav>" +
    (family ? '<a class="chamber-link" aria-expanded="false" href="'+esc(pollURL(e,{results:1,chamber:1}))+'">議席分布圖</a>' :
      chamberFamily(previous) ? link(previous,"原屆改選席次圖",{results:1,chamber:1,council:e.workbench.areas[0]||""}):"") +
    baseLink +
    (parent
      ? link(parent, "同屆縣市長結果", {
          results: 1,
          "election-region": "嘉義市",
        }) +
        link(parent, "嘉義市分區", {
          chart: "map",
          l: "town",
          "election-region": "嘉義市",
        })
      : "") +
    '<button id="poll-copy">複製連結</button></nav></header>' +
    (inconsistent
      ? '<p class="poll-note">' +
        inconsistent +
        " 個選區原表票數合計不一致，保留逐人票數，暫不計算比例及差距。</p>"
      : "") +
    (e.note ? '<p class="poll-note">' + esc(e.note) + "</p>" : "") +
    (e.kind==="補選" && !previous && /議員|立法委員|國大代表/.test(e.name) ?
      '<p class="poll-note">未收錄該屆改選名單，僅列本次補選結果。</p>':"") +
    (e.rerun
      ? '<p class="poll-note">當日 21 縣市，另含 ' +
        link(
          index.find((r) => r.id === e.rerun),
          "12 月 18 日嘉義市重行選舉",
        ) +
        "。</p>"
      : "") +
    (e.pollSummary
      ? "<p>合計投票數 " +
        num(e.pollSummary.cast) +
        " ／ 選舉人數 " +
        num(e.pollSummary.eligible) +
        " · 投票率 " +
        pct(e.pollSummary.cast, e.pollSummary.eligible) +
        "</p>"
      : "") +
    (Number.isFinite(e.reportedTurnout)
      ? "<p>公告投票率 " + e.reportedTurnout.toFixed(2) + "%</p>"
      : "") +
    '<div id="poll-visual"></div>' +
    (previous
      ? '<nav class="poll-related"><small>前次改選</small>' +
        link(previous, previous.date + " " + previous.name, {
          "election-region": e.workbench.areas[0] || "",
          results: 1,
        }) +
        "</nav>"
      : "") +
    (siblings.length
      ? '<nav class="poll-related"><small>同屆票種</small>' +
        siblings.map((r) => link(r, r.name)).join("") +
        "</nav>"
      : "") +
    '<footer><small>資料來源</small><a href="' +
    esc(about.href) +
    '">目錄與原表 ↗</a>' +
    sources
      .map(
        ([href, text]) =>
          '<a target="_blank" rel="noopener" href="' +
          esc(href) +
          '">' +
          esc(text) +
          " ↗</a>",
      )
      .join("") +
    "</footer>";
  $("#poll-copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $("#poll-copy").textContent = "已複製";
    } catch {
      window.prompt("複製連結", location.href);
    }
  };
  const main = $("#poll-visual");
  if (family) {
    const control = $(".chamber-link");
    const panel = document.createElement("section");
    panel.className = "poll-inline-chamber";
    panel.dataset.presentation = "chamber";
    panel.hidden = true;
    main.before(panel);
    let displayed;
    control.onclick = async event => {
      if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
      event?.preventDefault();
      panel.hidden = !panel.hidden;
      control.setAttribute("aria-expanded", String(!panel.hidden));
      control.textContent = panel.hidden ? "議席分布圖" : "收起議席圖";
      if (panel.hidden) return;
      const link = new URL(control.href);
      if (displayed !== link.href) {
        panel.textContent = "載入議席…";
        displayed = link.href;
        try {
          const { renderChamber } = await import("./chamber-page.js");
          await renderChamber(ctx, panel, { entry: e, index, rows, q: link.searchParams, inline: true });
        } catch {
          panel.textContent = "載入議席失敗，請重新開啟。";
          displayed = null;
        }
      }
    };
    if (q.get("show-chamber")==="1") queueMicrotask(()=>control.click());
  }
  const csv = document.createElement("button");
  csv.textContent = "下載本項 CSV";
  const display = (s) => ctx.editionText?.(s) || s;
  if (type !== "notice") $("#poll-copy").before(csv);
  csv.onclick = () => {
    const file = e.id + ".csv";
    const base = ["投票日", "名稱", "地區", "來源"];
    if (type === "recall") {
      const { yes, no, invalid, eligible } = e.total;
      ctx.csvTable(
        [...base, "同意", "不同意", "無效票", "選舉人數", "公告結果"],
        [
          [
            e.date,
            display(title),
            display(e.workbench.areas.join("、")),
            e.source,
            yes,
            no,
            invalid,
            eligible,
            display(e.passed ? "通過" : "未通過"),
          ],
        ],
        file,
      );
      return;
    }
    const data = rows.filter(
      (r, i) =>
        !$("#poll-list") || $("#poll-list button[data-row='" + i + "']"),
    );
    ctx.csvTable(
      [
        ...base,
        list || allocation ? "政黨" : "候選人",
        "推薦政黨",
        "票數",
        "分母",
        "分母票數",
        "比例 (%)",
        ...(list || allocation ? ["分配席次"] : ["當選標記"]),
        ...(allocation ? ["不分區", "僑選"] : []),
        "備註",
      ],
      data.flatMap((r) =>
        votes(r).map((c) => {
          const cast = r.voteShareBasis === "cast",
            d = r.partial ? null : cast ? r.cast : r.valid;
          const record =
            r.repeat ||
            e.parts?.find((p) => p.workbench.areas.includes(r.county)) ||
            e;
          return [
            record.date,
            display(title),
            display(placename(r)),
            record.source,
            c.name,
            list || allocation ? "" : c.party,
            c.votes,
            display(
              r.partial
                ? "待核"
                : cast
                  ? "投票數（含無效票）"
                  : allocation
                    ? "計票基礎"
                    : r.issues?.length
                      ? "候選人票數合計"
                      : "有效票",
            ),
            d,
            d && c.votes != null ? (100 * c.votes) / d : null,
            list || allocation ? c.seats : c.elected ? display("是") : "",
            ...(allocation ? [c.listed, c.overseas] : []),
            display([e.note, ...(r.issues || [])].filter(Boolean).join(" · ")),
          ];
        }),
      ),
      file,
    );
  };
  main.dataset.presentation = type;
  main.dataset.units = rows.length;
  function meter(amount, total, tint, limit) {
    return (
      '<div class="poll-meter"><i style="width:' +
      unit(amount, total) +
      ";background:" +
      tint +
      '"></i>' +
      (limit ? '<em style="left:' + limit + '%"></em>' : "") +
      "</div>"
    );
  }
  if (type === "notice") {
    main.innerHTML =
      '<section class="poll-notice"><small>' +
      esc(e.kind) +
      "</small><h2>投票日期已收錄，開票表待核</h2>" +
      (e.summary ? "<p>" + esc(e.summary) + "</p>" : "") +
      '<a href="' +
      esc(e.source) +
      '" target="_blank" rel="noopener">查閱原始文獻 ↗</a></section>';
    return;
  }
  if (type === "recall") {
    const { yes, no, invalid, eligible } = e.total,
      valid = yes + no,
      cast = valid + invalid;
    const modern = e.date >= "2017",
      threshold = modern ? 25 : 50;
    const rule = modern
      ? "https://web.cec.gov.tw/central/article/23743"
      : e.date >= "2015"
        ? "https://web.cec.gov.tw/central/article/44500"
        : "https://www.president.gov.tw/Page/294/36630";
    $("footer").insertAdjacentHTML(
      "beforeend",
      '<a target="_blank" rel="noopener" href="' +
        rule +
        '">當屆罷免規定 ↗</a>',
    );
    const measure = (r) =>
      modern ? r.total.yes : r.total.yes + r.total.no + r.total.invalid;
    const peers = index
      .filter((r) => r.kind === "罷免" && r.date === e.date)
      .sort(
        (a, b) => measure(b) / b.total.eligible - measure(a) / a.total.eligible,
      );
    const criterion = modern ? "同意票占選舉人總數" : "投票率";
    const verdict = (r) => (r.passed ? "通過" : "未通過");
    main.innerHTML =
      '<div class="recall-board"><section><small>罷免結果</small><h2>' +
      verdict(e) +
      "</h2>" +
      '<div class="poll-facts">' +
      fact("同意　" + num(yes) + " 票", pct(yes, valid)) +
      fact("不同意　" + num(no) + " 票", pct(no, valid)) +
      "</div>" +
      '<div class="poll-split">' +
      meter(yes, valid, "var(--poll-yes)") +
      "</div><small>有效票 " +
      num(valid) +
      " 票</small></section>" +
      "<section><small>" +
      criterion +
      "</small><h2>" +
      pct(measure(e), eligible) +
      "</h2>" +
      meter(measure(e), eligible, "var(--poll-yes)", threshold) +
      "<p>門檻 " +
      threshold +
      "% · " +
      (modern
        ? "同意票須達選舉人總數四分之一，且多於不同意票。"
        : "按當屆規定，投票人數須達選舉人總數一半，且同意票須超過有效票一半。") +
      "</p></section></div>" +
      '<div class="poll-facts">' +
      fact("選舉人數", num(eligible)) +
      fact("投票數", num(cast)) +
      fact("無效票", num(invalid)) +
      fact("投票率", pct(cast, eligible)) +
      "</div>" +
      (peers.length > 1
        ? "<h2>同日罷免案</h2><small>" +
          criterion +
          " · 細線為 " +
          threshold +
          '% 門檻</small><div class="recall-batch">' +
          peers
            .map(
              (r) =>
                '<a href="' +
                esc(pollURL(r)) +
                '" ' +
                (e === r ? 'aria-current="page"' : "") +
                "><span>" +
                esc(r.name) +
                "</span>" +
                meter(
                  measure(r),
                  r.total.eligible,
                  "var(--poll-yes)",
                  threshold,
                ) +
                "<b>" +
                pct(measure(r), r.total.eligible) +
                "</b><span>" +
                verdict(r) +
                "</span></a>",
            )
            .join("") +
          "</div>"
        : "");
    return;
  }
  function seats(pairs, label) {
    const counts = new Map();
    for (const [name, n] of pairs)
      if (n) counts.set(short(name), (counts.get(short(name)) || 0) + n);
    const sorted = [...counts].sort((a, b) => b[1] - a[1]),
      total = sorted.reduce((a, b) => a + b[1], 0);
    if (!total) return "";
    return (
      '<section class="poll-seats"><strong>' +
      label +
      " " +
      num(total) +
      '</strong><div aria-hidden="true">' +
      sorted
        .map(
          ([p, n]) =>
            '<i style="flex:' + n + ";background:" + color(p) + '"></i>',
        )
        .join("") +
      "</div><nav>" +
      sorted
        .map(([p, n]) => "<span>" + party(p) + " <b>" + n + "</b></span>")
        .join("") +
      "</nav></section>"
    );
  }
  const allocation = type === "allocation",
    list = type === "party";
  const placename = (r) =>
    type === "cities"
      ? r.county
      : type === "mayors" && e.name !== "原住民區長"
        ? r.county || r.name
        : r.name;
  // Compare actual outcomes, never infer a seat cut-off from vote rank.
  function fieldPlot(candidates, elected, basis) {
    const last = candidates.filter(c => c.elected).at(-1);
    const next = candidates.find(c => !c.elected);
    if (elected.length < 2 || !next || !last || candidates.length > 70 ||
        !candidates.every(c => Number.isFinite(c.votes)) || !candidates[0].votes) return "";
    const badge = (c, label) => '<div><small>'+label+'</small><b>'+esc(c.name)+'</b> '+num(c.votes)+' 票</div>';
    return '<section class="field-plot" aria-label="個人得票排序">' +
      '<header>'+badge(last,"當選者最低票")+'<div><small>相差票數</small><b>'+num(Math.abs(last.votes-next.votes))+'</b></div>'+
      badge(next,"未當選者最高票")+'</header><div class="field-bars">'+candidates.map((c,i) => {
        const text=esc(c.name+" · "+num(c.votes)+" 票 · "+pct(c.votes,basis)+" · "+(c.elected?"當選":"未當選"));
        return '<button type="button" data-rank="'+i+'" aria-label="'+text+'" class="'+(c.elected?"won":"lost")+
          (c===last||c===next?" boundary":"")+'"><i style="height:'+unit(c.votes,candidates[0].votes)+'"></i></button>';
      }).join("")+'</div><div class="field-readout"><span>亮色為當選者</span><span role="status">點選直條定位候選人</span></div></section>';
  }
  function splitVote(candidates,basis) {
    if (!candidates.every(c=>Number.isFinite(c.votes)) || candidates.reduce((sum,c)=>sum+c.votes,0)!==basis) return "";
    return '<div class="poll-composition" aria-hidden="true">'+candidates.map(c=>
      '<i style="width:'+unit(c.votes,basis)+';background:'+color(c.party)+'" title="'+esc(c.name)+' '+pct(c.votes,basis)+'"></i>'
    ).join("")+'</div>';
  }
  function sheet(r) {
    const basis = r.voteShareBasis === "cast" ? r.cast : r.valid;
    const share = !r.partial && !!basis;
    const candidates = votes(r),
      elected = winners(r),
      top = candidates[0];
    const gap =
      share &&
      !list &&
      !allocation &&
      elected.length === 1 &&
      top.elected &&
      candidates.length > 1 &&
      type !== "indirect";
    const withSeats = allocation || (list && r === rows[0]);
    const heading =
      type === "indirect"
        ? "國民大會代表間接投票"
        : allocation
          ? "分配基礎"
          : list && r === rows[0]
            ? "全臺政黨票"
            : placename(r) === "全國"
              ? "全臺"
              : placename(r);
    const labels = allocation
      ? "計票基礎"
      : r.voteShareBasis === "cast"
        ? "投票數（含無效票）"
        : r.issues?.length
          ? "候選人票數合計"
          : "有效票";
    const note = r.partial
      ? (e.winnersOnly?.includes(r.id)
          ? "僅列已知當選名單"
          : "票數未齊或原表合計待核") + " · 不計比例與差距"
      : "";
    return (
      '<article class="poll-sheet" data-contest="' +
      esc(r.id) +
      '"><h2>' +
      esc(heading) +
      "</h2>" +
      (note ? '<p class="poll-note">' + note + "</p>" : "") +
      (r.issues?.length ? "<p>" + esc(r.issues.join(" · ")) + "</p>" : "") +
      '<div class="poll-facts">' +
      (share ? fact(labels, num(basis)) : "") +
      (gap
        ? fact("前兩名相差", num(top.votes - candidates[1].votes) + " 票")
        : "") +
      (r.eligible && r.cast != null
        ? fact(
            type === "indirect" ? "應投票人數" : "投票率",
            type === "indirect" ? num(r.eligible) : pct(r.cast, r.eligible),
          )
        : "") +
      (type !== "indirect" && r.cast != null
        ? fact("投票數", num(r.cast))
        : "") +
      (r.invalid != null ? fact("無效票", num(r.invalid)) : "") +
      (!list && !allocation && elected.length && candidates.length > 1
        ? fact("當選人數", elected.length)
        : !r.partial && candidates.length === 1 && type !== "indirect"
          ? fact("參選人數", "1 人")
          : "") +
      "</div>" +
      (r.repeat ? link(r.repeat, "重行選舉 · " + r.repeat.date) : "") +
      (share && !allocation && !list && !r.issues?.length && type !== "indirect"
        ? gap ? splitVote(candidates,basis) : fieldPlot(candidates,elected,basis)
        : "") +
      '<div class="poll-table' +
      (withSeats ? " has-seats" : "") +
      '"><div class="poll-row poll-columns"><span>' +
      (list || allocation ? "政黨" : "候選人") +
      "</span><span>票數</span><span>" +
      (share
        ? allocation
          ? "占比"
          : r.voteShareBasis === "cast"
            ? "占投票數"
            : "得票率"
        : "") +
      "</span>" +
      (withSeats
        ? "<span>" + (allocation ? "不分區 ／ 僑選" : "分配席次") + "</span>"
        : "") +
      "</div>" +
      candidates
        .map((c) => {
          const p = list || allocation ? c.name : c.party;
          return (
            '<div class="poll-row" data-votes="' +
            (c.votes ?? "") +
            '"><span><b>' +
            (list || allocation
              ? party(p)
              : candidatePortrait(c.name,"catalog-"+e.id,p) + esc(c.name) +
                (c.elected ? electedMark : "") +
                (c.tied ? " · 同票" : "")) +
            "</b>" +
            (list || allocation ? "" : "<small>" + party(p) + "</small>") +
            "</span><span>" +
            num(c.votes) +
            "</span><strong>" +
            (share ? pct(c.votes, basis) : "") +
            "</strong>" +
            (withSeats
              ? "<b>" +
                (allocation
                  ? num(c.listed) + " ／ " + num(c.overseas)
                  : num(c.seats)) +
                "</b>"
              : "") +
            (share && candidates.length > 1
              ? meter(c.votes, basis, color(p))
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      (r.correction
        ? "<p>" +
          esc(r.correction.note) +
          ' <a target="_blank" rel="noopener" href="' +
          esc(r.correction.source) +
          '">核對原件 ↗</a></p>'
        : "") +
      "</article>"
    );
  }
  if (!rows.length) throw Error("Missing returns");
  main.onpointerover = main.onfocusin = (event) => {
    const bar = event.target.closest("[data-rank]");
    if (bar) bar.closest(".field-plot").querySelector("[role=status]").textContent = bar.getAttribute("aria-label");
  };
  main.onclick = event => {
    const bar = event.target.closest("[data-rank]");
    if (!bar) return;
    const panel = bar.closest(".poll-sheet");
    for (const row of panel.querySelectorAll(".poll-focused")) row.classList.remove("poll-focused");
    const target = panel.querySelectorAll(".poll-row[data-votes]")[Number(bar.dataset.rank)];
    target.classList.add("poll-focused");
    target.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});
  };
  if (type === "cities") {
    main.innerHTML =
      '<div class="poll-cities">' + rows.map(sheet).join("") + "</div>";
    return;
  }
  const seatsFromVotes = list || allocation;
  if (seatsFromVotes)
    main.innerHTML = seats(
      rows[0].candidates.map((c) => [c.name, c.seats]),
      "分配席次",
    );
  if (rows.length === 1) {
    const r = rows[0];
    if (!seatsFromVotes && winners(r).length > 1)
      main.insertAdjacentHTML(
        "beforeend",
        seats(
          winners(r).map((c) => [c.party, 1]),
          "當選席次",
        ),
      );
    main.insertAdjacentHTML("beforeend", sheet(r));
    return;
  }
  const common = list || type === "province";
  const mayor = type === "mayors";
  const initial = q.get("district");
  const norm = (s) =>
    (ctx.normalizeSearchText?.(s) || s)
      .replace(/[台臺]/g, "台")
      .replace(/[\s·]/g, "");
  const covers = (r, a) => r.county === a || (!r.county && r.name.includes(a));
  const areas = [
    ...new Set([
      ...rows.map((r) => r.county).filter(Boolean),
      ...e.workbench.areas.filter((a) => rows.some((r) => covers(r, a))),
    ]),
  ];
  const region = areas.includes(area)
    ? area
    : areas.find((a) => locationAliases(a).includes(area));
  const partOf = (r) =>
    e.parts?.find(
      (p) =>
        p.local?.includes(r.archive) || p.workbench.areas.includes(r.county),
    );
  const label = common ? "統計範圍" : mayor ? "改選地區" : "選區";
  main.insertAdjacentHTML(
    "beforeend",
    '<div class="poll-work"><aside><div class="poll-tools">' +
      (e.parts
        ? '<select aria-label="改選範圍" id="poll-part"><option value="">全部縣市</option>' +
          e.parts
            .map(
              (p) =>
                '<option value="' +
                esc(p.id) +
                '">' +
                esc(p.name) +
                "</option>",
            )
            .join("") +
          "</select>"
        : "") +
      (areas.length > 1 && !common && !mayor
        ? '<select aria-label="縣市" id="poll-region"><option value="">全部縣市</option>' +
          areas
            .map(
              (a) => '<option value="' + esc(a) + '">' + esc(a) + "</option>",
            )
            .join("") +
          "</select>"
        : "") +
      '<input id="poll-search" type="search" placeholder="' +
      (list ? "地區或政黨" : "地區、候選人或政黨") +
      '" aria-label="篩選' +
      label +
      '"></div>' +
      '<output></output><div id="poll-list"></div></aside><section id="poll-detail"></section></div>',
  );
  const search = $("#poll-search"),
    parts = $("#poll-part"),
    counties = $("#poll-region"),
    menu = $("#poll-list"),
    detail = $("#poll-detail");
  if (parts) parts.value = part?.id || "";
  if (counties) counties.value = region || "";
  search.value = q.get("find") || "";
  let current =
    rows.find((r) => r.id === initial) ||
    (region && rows.find((r) => covers(r, region)));
  let selected = Boolean(current);
  function show(sync = true) {
    detail.innerHTML = current
      ? sheet(current)
      : "<p>沒有符合條件的" + label + "</p>";
    for (const btn of menu.children)
      btn.setAttribute(
        "aria-pressed",
        String(rows[Number(btn.dataset.row)] === current),
      );
    if(family){
      const council=current&&jurisdiction(e,current);
      $(".chamber-link").href=pollURL(e,{results:1,chamber:1,...(council?{council}:{})});
    }
    const mapLink = page.querySelector(".poll-mast a[href*='atlas=1']");
    if (mapLink) {
      const target = {};
      if (selected && current) {
        if (e.workbench.election === "legislator") {
          const [, prefix, county, district] = current.id.split(":");
          target.r = prefix + county + ":" + district + "/000";
        } else if (!e.workbench.election) target.district = current.id;
        else if (current.county) target.locate = current.county;
      }
      mapLink.href = pollURL(e, {
        atlas: 1,
        chart: "map",
        ...(mayor || common ? { l: "county" } : {}),
        ...target,
      });
    }
    if (sync) {
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({
        district: current?.id,
        find: search.value,
        part: parts?.value,
        "election-region":
          counties?.value || ((mayor || common) && current?.county),
      })) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null, "", url);
    }
  }
  function update(sync = true) {
    const query = norm(search.value);
    const found = rows.filter(
      (r) =>
        (!parts?.value || partOf(r)?.id === parts.value) &&
        (!counties?.value || covers(r, counties.value)) &&
        (!query ||
          norm(
            r.name +
              " " +
              r.candidates
                .map(
                  (c) => c.name + " " + (c.party || "") + " " + short(c.party),
                )
                .join(" "),
          ).includes(query)),
    );
    const elected = found.flatMap(winners);
    const available = found.filter((r) => !r.partial && r.valid).length;
    csv.disabled = !found.length;
    csv.textContent =
      found.length === rows.length ? "下載本項 CSV" : "下載篩選結果 CSV";
    $("output").innerHTML =
      "<small>" +
      label +
      " " +
      found.length +
      " / " +
      rows.length +
      (available < found.length
        ? "　可計比例 " + available + " / " + found.length
        : "") +
      "</small>" +
      (common
        ? ""
        : seats(
            elected.map((c) => [c.party, 1]),
            mayor ? "當選人數" : "表列當選席次",
          ));
    menu.innerHTML = found
      .map((r) => {
        const win = winners(r),
          n = rows.indexOf(r);
        const summary = common
          ? num(r.valid) + " 票"
          : win.map((c) => esc(c.name)).join("、") || "未列當選人";
        const one = win.length === 1 && !common;
        const margin =
          one &&
          r.valid &&
          !r.partial &&
          r.candidates.length > 1 &&
          votes(r)[0].elected;
        return (
          '<button data-row="' +
          n +
          '"><b>' +
          esc(common && n === 0 ? (list ? "全臺" : "臺灣省") : placename(r)) +
          "</b><small>" +
          (one ? partyIcon(short(win[0].party), ctx.state.e) : "") +
          (win.length>1 && !common
            ? '<span class="poll-winner-text">'+summary+'</span><i class="poll-dots" aria-hidden="true">'+
              win.map(c=>'<i style="background:'+color(c.party)+'" title="'+esc(c.name+" · "+short(c.party))+'"></i>').join("")+'</i>'
            : summary) +
          "</small><span>" +
          (common
            ? ""
            : r.partial
              ? "部分票數"
              : margin
                ? "差 " + num(win[0].votes - votes(r)[1].votes) + " 票"
                : one && r.candidates.length === 1
                  ? "同額競選"
                  : win.length + " 席") +
          "</span></button>"
        );
      })
      .join("");
    if (!found.includes(current)) current = found[0];
    show(sync);
    if (type === "districts") {
      const grid = $(".district-seats") || document.createElement("div");
      grid.className = "district-seats";
      grid.setAttribute("aria-label", "當選席位，依選區順序");
      grid.innerHTML = found
        .flatMap((r) =>
          winners(r).map(
            (c) =>
              '<button style="--party:' +
              color(c.party) +
              '" data-seat="' +
              rows.indexOf(r) +
              '" title="' +
              esc(placename(r) + " · " + c.name + " · " + short(c.party)) +
              '" aria-label="' +
              esc(placename(r) + " · " + c.name) +
              '"></button>',
          ),
        )
        .join("");
      grid.onclick = (ev) => {
        const b = ev.target.closest("button");
        if (b) {
          const row = menu.querySelector('[data-row="' + b.dataset.seat + '"]');
          row.click();
          row.scrollIntoView({ block: "nearest" });
        }
      };
      $("output").after(grid);
      highlightSeat();
    }
    const chosen = menu.querySelector('[aria-pressed="true"]');
    if (chosen) menu.scrollTop = chosen.offsetTop;
  }
  function highlightSeat() {
    for (const b of page.querySelectorAll("[data-seat]"))
      b.setAttribute(
        "aria-pressed",
        String(rows[Number(b.dataset.seat)] === current),
      );
  }
  menu.onclick = (ev) => {
    const button = ev.target.closest("button");
    if (button) {
      selected = true;
      current = rows[Number(button.dataset.row)];
      show();
      highlightSeat();
      if (detail.getBoundingClientRect().top < 0)
        detail.scrollIntoView({ block: "start" });
    }
  };
  for (const input of [search, parts, counties])
    if (input) input.oninput = () => update();
  update(false);
}
