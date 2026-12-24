import {
  assembleChambers,
  chamberFamily,
  chamberLayout,
  hasThreshold,
  institutions,
} from "../data/chambers.js";
import lists from "../data/chamber-lists.json" with { type: "json" };
import { loadElectionContests } from "../data/election-workbench.js";
import { pollID, pollURL } from "./election-entry.js";
import { candidatePortrait } from "./candidate-portraits.js";
import { partyIcon } from "./party-emblems.js";
import "../styles/chamber.css";

const colors = {
  國民黨: "#306ada",
  民進黨: "#139767",
  民眾黨: "#20aebc",
  親民黨: "#e48234",
  新黨: "#d8b427",
  無黨籍: "#8593a8",
  未列黨籍: "#91949b",
  台灣團結聯盟: "#b47e40",
  時代力量: "#e7b335",
  台灣基進: "#bc5741",
  無黨團結聯盟: "#946d99",
  綠黨: "#77a63d",
};
const benchOrder = [
  "民進黨",
  "台灣基進",
  "時代力量",
  "台灣團結聯盟",
  "民眾黨",
  "親民黨",
  "國民黨",
  "新黨",
  "無黨籍",
];
const benchIndex = (p) =>
  benchOrder.includes(p) ? benchOrder.indexOf(p) : benchOrder.length;
const extra = [
  "#a56395",
  "#58789a",
  "#987662",
  "#95924f",
  "#709491",
  "#8f83ca",
  "#c97072",
  "#95604c",
  "#6b7d4c",
  "#d89f6a",
];
const counts = (seats, key) => {
  const tally = new Map();
  for (const s of seats) tally.set(s[key], (tally.get(s[key]) || 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1]);
};
const institution = (family, area) =>
  area
    ? area + (family === "district" ? "民代表會" : "議會")
    : institutions[family];
const arc = (r) =>
  "M" + (450 - r) + " 450a" + r + " " + r + " 0 0 1 " + 2 * r + " 0";

export async function renderChamber(
  ctx,
  page,
  { entry, index, rows, q, inline = false },
) {
  const esc = (s) => ctx.esc(String(s ?? ""));
  const $ = (s) => page.querySelector(s);
  const cached = new Map([[entry.id, rows]]);
  const terms = index.filter(chamberFamily);
  if (!inline) page.dataset.presentation = "chamber";
  let serial = 0;
  async function change(source, requested, initial = false) {
    const ticket = ++serial;
    const family = chamberFamily(source);
    const series = terms.filter((e) => chamberFamily(e) === family);
    const same = series.filter((e) => e.date === source.date);
    page.setAttribute("aria-busy", "true");
    const returns = await Promise.all(
      same.map(async (e) => {
        if (!cached.has(e.id))
          cached.set(e.id, await loadElectionContests(ctx.loadJSON, e));
        return { e, rows: cached.get(e.id) };
      }),
    );
    if (ticket !== serial) return;
    const groups = assembleChambers(returns, lists);
    const areas = [...groups.keys()];
    const area = groups.has(requested)
      ? requested
      : (areas.find(
          (a) =>
            source.workbench.areas.some((c) => a.startsWith(c)) &&
            (!requested || a.startsWith(requested)),
        ) ??
        areas.find((a) =>
          source.workbench.areas.some((c) => a.startsWith(c)),
        ) ??
        areas[0]);
    const seats = groups.get(area);
    if (!seats?.length) throw Error("此屆尚無席位資料");
    const sources = [...new Set(seats.map((s) => s.e))];
    const active = sources.includes(source) ? source : sources[0];
    const id = pollID(active);
    const dates = [...new Set(series.map((e) => e.date))].sort().reverse();
    const title = institution(family, area);
    const year = active.date.slice(0, 4);
    if (!inline) {
      ctx.state.e = id;
      const picker = ctx.$("#election");
      picker.querySelector("[data-integrated]")?.remove();
      const summary = new Option(
        year + " · " + title + "（改選）",
        "",
        false,
        true,
      );
      summary.disabled = true;
      summary.hidden = true;
      summary.dataset.integrated = "";
      picker.prepend(summary);
      summary.selected = true;
      ctx.refreshElectionLabel?.();
      document.body.dataset.election = id;
      document.title = year + " " + title + " · 議席分布｜臺灣選舉觀測";
    }
    const options = (items, value) =>
      items
        .map(
          ([k, label]) =>
            '<option value="' +
            esc(k) +
            '"' +
            (k === value ? " selected" : "") +
            ">" +
            esc(label) +
            "</option>",
        )
        .join("");
    const named = seats.filter((s) => s.name).length;
    const total = seats.length;
    const parties = counts(seats, "party").sort(([a], [b]) => benchIndex(a) - benchIndex(b)),
      kinds = counts(seats, "kind");
    let ci = 0;
    const palette = new Map(
      parties.map(([p]) => [p, ctx.COLORS?.[p] ? ctx.color(p) : colors[p] || extra[ci++ % extra.length]]),
    );
    const threshold = hasThreshold(active);
    const { slots, radius, rings, cut } = chamberLayout(total, threshold);
    const rimRadius = rings.at(-1) + radius + 12;
    const rimPoint = a => (450 - Math.cos(a) * rimRadius) + " " + (450 - Math.sin(a) * rimRadius);
    let start = 0;
    const segments = parties.map(([party, n]) => {
      const gap = Math.min(.004, n / total * .4);
      const a = Math.PI * start / total + gap;
      start += n;
      const b = Math.PI * start / total - gap;
      return '<path d="M' + rimPoint(a) + ' A' + rimRadius + ' ' + rimRadius + ' 0 0 1 ' + rimPoint(b) +
        '" stroke="' + palette.get(party) + '" stroke-width="6"/>';
    }).join("");
    const sparse = year === "1989" && family === "ly";
    const notes = sources.flatMap((e) => (e.note ? [e.note] : []));
    if (named < total)
      notes.push(total - named + " 席僅有政黨分配數，未列姓名。");
    const listFile =
      sources.some((e) => e.name.endsWith("（政黨票）")) && lists[year]?.file;
    const back = pollURL(active, {
      results: 1,
      ...(area ? { "election-region": seats[0].r.county } : {}),
      ...(family === "district" ? { district: seats[0].r.id } : {}),
    });
    page.innerHTML =
      (inline
        ? ""
        : `
      <header class="poll-mast"><div><time>${esc(active.date.replaceAll("-", " / "))}　·　${sparse ? "增額選出" : "改選結果"}</time>
        <h1>${esc(title)} · 議席分布</h1></div><nav>
        <a href="${esc(back)}">選舉結果 ↗</a>
        ${family === "ly" && year === "2024" ? '<a href="explore/?e=legislator&chart=small&detail=0">席次試算 ↗</a>' : ""}
        </nav></header>`) +
      `
      <div class="hem-tools">
        <select id="hem-family" aria-label="議會類別">${options(Object.entries(institutions), family)}</select>
        <select id="hem-term" aria-label="改選日期">${options(
          dates.map((d) => [
            d,
            d.slice(0, 4) +
              (dates.some((t) => t !== d && t.slice(0, 4) === d.slice(0, 4))
                ? " · " +
                  (series.find((e) => e.date === d).name.startsWith("直轄")
                    ? "直轄市"
                    : "縣市")
                : ""),
          ]),
          active.date,
        )}</select>
        ${
          area
            ? '<select id="hem-area" aria-label="議會所在地">' +
              options(
                areas.map((a) => [a, a]),
                area,
              ) +
              "</select>"
            : ""
        }
        <input id="hem-search" type="search" aria-label="搜尋當選人或政黨" placeholder="搜尋當選人或政黨">
        <select id="hem-order" ${kinds.length < 2 ? "hidden" : ""} aria-label="座位排列"><option value="party">按黨籍排列</option><option value="kind">按類別排列</option></select>
      </div>
      ${notes.length ? '<p class="poll-note">' + esc(notes.join(" ")) + "</p>" : ""}
      <div class="hem-body">
       <div class="hem-plot">
        <div class="hem-types">${kinds.length === 1 ? "<small>" + esc(kinds[0][0]) + " · 每點一席</small>" : kinds.map(([k, n], i) => '<button data-kind="' + i + '" aria-pressed="false">' + esc(k) + " <b>" + n + "</b></button>").join("")}</div>
        <div class="hem-house" data-size="${total<=11?"small":"full"}">
        <svg viewBox="0 0 900 490" role="group" aria-label="${esc(title)}，每點一席，共 ${total} 席">
          <g fill="none" stroke="currentColor" pointer-events="none">
          ${rings.map((r) => '<path d="' + arc(r) + '" stroke-width="' + radius * 2.36 + '" opacity=".05"/>').join("")}
          <g class="hem-arc">${segments}</g>
          ${threshold ? '<path class="hem-cut" role="img" d="M450 ' + (450 - rings.at(-1) - radius - 18) + " V" + (450 - rings[0] + radius + 16) + '" stroke-width="2" stroke-dasharray="5 5" aria-label="過半 ' + cut + ' 席"/>' : ""}
          </g>
          ${threshold ? '<path d="M444 '+(450-rings[0]+radius+16)+'h12l-6 9Z" fill="currentColor" pointer-events="none"/>' : ""}
          <text class="hem-total" x="450" y="380" text-anchor="middle">${total}</text>
          <text x="450" y="423" text-anchor="middle" font-size="21">${sparse ? "增額選出" : threshold ? "本屆選出" : "已收錄"} · 席</text>
          <g class="hem-dots"></g>
          <g class="hem-labels" pointer-events="none"></g>
        </svg>
        </div>
        <div class="hem-read" aria-live="polite"></div>
       </div>
       <aside class="hem-legend">
        <div class="hem-spectrum" aria-hidden="true">${parties.map(([p,n])=>'<i style="flex:'+n+';background:'+palette.get(p)+'"></i>').join("")}</div>
        <div class="hem-row"><span>黨籍 · 可多選</span><span>席次</span><span>占比</span></div>
        ${parties
          .map(
            (
              [p, n],
              i,
            ) => `<button class="hem-row" data-party="${i}" aria-pressed="false" style="--pc:${palette.get(p)};--share:${(n * 100) / total}%">
         <span><i class="hem-key"></i>${partyIcon(p, id)}${esc(p)}</span><b>${n}</b><span>${((100 * n) / total).toFixed(1)}%</span></button>`,
          )
          .join("")}
        <button id="hem-reset">清除標示</button>
       </aside>
      </div>
      <footer><small>每點一席 · 示意排列，非實際座位</small>
       ${sources.map((e) => '<a href="' + esc(pollURL(e, { results: 1, ...(area ? { "election-region": seats[0].r.county } : {}) })) + '">' + esc(e.name) + " ↗</a>").join("")}
       ${active.references?.[0] && year === "1991" ? '<a href="' + esc(active.references[0][0]) + '">' + esc(active.references[0][1]) + " ↗</a>" : ""}
       ${listFile ? "<small>當選名單 · " + esc(listFile) + "</small>" : ""}
      </footer>`;
    page.removeAttribute("aria-busy");
    const go = (e, a) =>
      change(e, a).catch((err) => {
        if (ticket + 1 !== serial) return;
        page.removeAttribute("aria-busy");
        page.querySelector(".hem-tools").replaceWith(
          Object.assign(document.createElement("p"), {
            textContent: "切換失敗，仍顯示原屆結果。請重新整理。",
          }),
        );
        console.error(err);
      });
    $("#hem-family").onchange = (ev) =>
      go(terms.find((e) => chamberFamily(e) === ev.target.value));
    $("#hem-term").onchange = (ev) =>
      go(
        series.find((e) => e.date === ev.target.value),
        area,
      );
    if (area) $("#hem-area").onchange = (ev) => go(active, ev.target.value);
    const order = $("#hem-order"),
      search = $("#hem-search"),
      read = $(".hem-read");
    const buttons = [...page.querySelectorAll("[data-party],[data-kind]")];
    const coalition = new Set();
    const names = seats.map((s) =>
      [s.party, s.name, s.kind].filter(Boolean).join(" · "),
    );
    const norm = (t) =>
      (ctx.normalizeSearchText?.(t) || t).replaceAll("臺", "台").trim();
    let haystack, locale;
    let pinned =
      initial && q.has("seat") ? seats[Number(q.get("seat")) - 1] : null;
    let filter = null,
      dots = [];
    if (initial) {
      if (q.get("seat-order") === "kind") order.value = "kind";
      for (const p of parties)
        if (q.get("bloc")?.split(",").includes(p[0])) coalition.add(p[0]);
      if (!coalition.size)
        filter = buttons.find(
          (b) =>
            b.hasAttribute("data-kind") &&
            kinds[b.dataset.kind][0] === q.get("seat-kind"),
        );
      if (!coalition.size && !filter) search.value = q.get("seat-search") || "";
    }
    function sync() {
      if (inline) return;
      history.replaceState(
        null,
        "",
        pollURL(active, {
          results: 1,
          chamber: 1,
          ...(area ? { council: area } : {}),
          ...(coalition.size ? { bloc: [...coalition].join(",") } : {}),
          ...(filter ? { "seat-kind": kinds[filter.dataset.kind][0] } : {}),
          ...(search.value ? { "seat-search": search.value } : {}),
          ...(pinned ? { seat: seats.indexOf(pinned) + 1 } : {}),
          ...(order.value === "kind" ? { "seat-order": "kind" } : {}),
        }),
      );
    }
    function display(s, group = filter) {
      const key = group?.dataset.party != null ? "party" : "kind";
      const value =
        group && (key === "party" ? parties : kinds)[group.dataset[key]][0];
      const text = norm(search.value);
      if (text && (!haystack || locale !== document.documentElement.lang)) {
        locale = document.documentElement.lang;
        haystack = names.map(norm);
      }
      const showSum = !group && coalition.size;
      let count = 0;
      for (const dot of dots) {
        const i = +dot.dataset.index,
          seat = seats[i];
        const match =
          (!value || seat[key] === value) &&
          (!showSum || coalition.has(seat.party)) &&
          (!text || haystack[i].includes(text));
        if (match) count++;
        dot.classList.toggle("dim", !match);
        dot.classList.toggle("pointed", s === seat);
        if (dot.getAttribute("aria-pressed") !== String(pinned === seat))
          dot.setAttribute("aria-pressed", String(pinned === seat));
      }
      for (const b of buttons)
        b.setAttribute(
          "aria-pressed",
          String(
            b === filter ||
              (b.hasAttribute("data-party") &&
                coalition.has(parties[b.dataset.party][0])),
          ),
        );
      if (!s && (value || text || showSum)) {
        read.innerHTML =
          "<div><strong>" +
          esc(value || (showSum ? "試算合計" : "搜尋結果")) +
          "</strong>　" +
          (count
            ? count +
              " / " +
              total +
              " 席　" +
              ((count * 100) / total).toFixed(1) +
              "%"
            : "沒有符合的席位") +
          "</div>";
        return;
      }
      s ??= pinned;
      if (!s) {
        read.innerHTML =
          "<div><strong>" +
          (named === total ? "席位詳情" : named + " 席具名") +
          "</strong><p>移到席位查看資料，點選固定。多選黨籍可試算合計。</p></div>";
        return;
      }
      const portrait = s.name
        ? candidatePortrait(
            s.name,
            family === "ly" && year === "2024"
              ? "legislator"
              : "catalog-" + s.e.id,
            s.party,
          )
        : "";
      const region = s.allocation
        ? s.rank
          ? "名單第 " + s.rank + " 位"
          : "僅列政黨分配"
        : s.r.name;
      const voteLabel = s.allocation
        ? s.e.allocation
          ? "候選人合計"
          : "政黨票"
        : "個人得票";
      read.innerHTML =
        portrait +
        "<div><strong>" +
        esc(s.name || s.party) +
        "</strong>　" +
        partyIcon(s.party, id) +
        esc((s.name ? s.party + " · " : "") + s.kind) +
        "<p>" +
        esc(region) +
        (Number.isFinite(s.votes)
          ? "　" + voteLabel + " " + s.votes.toLocaleString("en-US") + " 票"
          : "") +
        "</p></div>" +
        (s === pinned
          ? '<a href="' +
            esc(
              pollURL(s.e, {
                results: 1,
                ...(s.r ? { district: s.r.id } : {}),
              }),
            ) +
            '">查看票表 ↗</a>'
          : "");
    }
    function draw() {
      $(".hem-arc").style.display = order.value === "kind" ? "none" : "";
      const orderBy =
        order.value === "kind"
          ? kinds
          : [...parties].sort(([a], [b]) => benchIndex(a) - benchIndex(b));
      const sorted = orderBy.flatMap(([k]) =>
        seats.filter((s) => s[order.value] === k),
      );
      $(".hem-dots").innerHTML = slots
        .map(({ x, y }, i) => {
          const s = sorted[i],
            pos = seats.indexOf(s);
          return (
            '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            radius +
            '" fill="' +
            palette.get(s.party) +
            '" data-index="' +
            pos +
            '" role="button" tabindex="0" aria-label="' +
            esc(names[pos]) +
            '"/>'
          );
        })
        .join("");
      if (total <= 11)
        $(".hem-labels").innerHTML = slots
          .map(({ angle }, i) => {
            const name = sorted[i].name;
            return !name || name.length > 5
              ? ""
              : '<text font-size="18" x="' +
                  (450 + 260 * Math.cos(angle)) +
                  '" y="' +
                  (445 - 260 * Math.sin(angle)) +
                  '" text-anchor="middle">' +
                  esc(name) +
                  "</text>";
          })
          .join("");
      dots = [...page.querySelectorAll(".hem-dots circle")];
      for (const dot of dots) {
        const s = seats[+dot.dataset.index];
        dot.onpointerenter = dot.onfocus = () => display(s);
        dot.onpointerleave = dot.onblur = () => display();
        dot.onclick = () => {
          pinned = pinned === s ? null : s;
          coalition.clear();
          search.value = "";
          filter = null;
          sync();
          display();
        };
        dot.onkeydown = (ev) => {
          if (["Enter", " "].includes(ev.key)) {
            ev.preventDefault();
            dot.onclick();
          }
        };
      }
      display();
      sync();
    }
    for (const b of buttons) {
      b.onpointerenter = () => display(null, b);
      b.onpointerleave = () => display();
      b.onclick = () => {
        if (b.hasAttribute("data-party")) {
          const party = parties[b.dataset.party][0];
          if (coalition.has(party)) coalition.delete(party);
          else coalition.add(party);
          filter = null;
        } else {
          coalition.clear();
          filter = filter === b ? null : b;
        }
        search.value = "";
        pinned = null;
        sync();
        display();
      };
    }
    $("#hem-reset").onclick = () => {
      filter = null;
      coalition.clear();
      pinned = null;
      search.value = "";
      if (order.value !== "party") {
        order.value = "party";
        draw();
        return;
      }
      sync();
      display();
    };
    search.oninput = () => {
      pinned = null;
      coalition.clear();
      filter = null;
      sync();
      display();
    };
    order.onchange = draw;
    draw();
  }
  await change(entry, q.get("council") || q.get("election-region"), true);
}
