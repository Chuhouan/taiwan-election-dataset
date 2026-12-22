import { loadElectionContests } from "../data/election-workbench.js";
import { electedMark } from "./elected-mark.js";
import "../styles/register.css";

const count = (n) => (n == null ? "—" : n.toLocaleString("en-US"));
const percent = (v, n) => (n ? ((100 * v) / n).toFixed(2) + "%" : "—");
const kinds = ["改選", "補選", "重行選舉", "公投", "修憲複決", "罷免", "間接選舉"];
const cache = new Map();
function load(file) {
  if (!cache.has(file))
    cache.set(
      file,
      fetch(new URL("register/" + file, document.baseURI))
        .then((r) => {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        })
        .catch((e) => {
          cache.delete(file);
          throw e;
        }),
    );
  return cache.get(file);
}

export async function openRegister(ctx) {
  const esc = (value) => ctx.esc(String(value));
  const normalize = (s) =>
    (ctx.normalizeSearchText?.(s) || s)
      .replace(/[台臺]/g, "台")
      .replace(/[\s·（）()]/g, "");
  const dialog = document.createElement("dialog");
  dialog.id = "election-register";
  dialog.setAttribute("aria-labelledby", "er-title");
  const $ = (s) => dialog.querySelector(s);
  const options = (values) =>
    values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  const url = new URL(location.href);
  const original = url.searchParams.has("register");
  let active,
    records = [],
    matches = [],
    limit = 80,
    version = 0;
  const updateLink = (id, area) => {
    if (!original) return;
    if (id) url.searchParams.set("register", id);
    else url.searchParams.delete("register");
    if (area) url.searchParams.set("district", area);
    else url.searchParams.delete("district");
    for (const key of ["q", "year", "kind", "level"]) {
      const value = id && field(key).value;
      if (value) url.searchParams.set("reg-" + key, value);
      else url.searchParams.delete("reg-" + key);
    }
    history.replaceState(history.state, "", url);
  };
  dialog.innerHTML = `<header><h2 id="er-title">歷屆選舉總目錄</h2><span>解嚴以來，附前史</span><a href="./explore/?mode=history&amp;archive=all&amp;archive-year=all">歷史資料室 ↗</a><button type="button" aria-label="關閉目錄" class="er-close">×</button></header>
    <form class="er-tools">
      <input name="q" aria-label="搜尋目錄" type="search" placeholder="搜尋地名、職位、案名或年份">
      <select name="year" aria-label="年份"><option value="">全部年份</option></select>
      <select name="kind" aria-label="類型"><option value="">全部類型</option>${options(kinds)}</select>
      <select name="level" aria-label="資料狀態"><option value="">全部資料狀態</option>${options(["原始資料", "得票明細", "席次明細", "部分票數", "待補票數"])}</select>
      <button type="reset">重設</button><output aria-live="polite">讀取中…</output>
    </form>
    <div class="er-main"><section aria-label="目錄條目"></section><article aria-live="polite"></article></div>
    <footer>按票種或案件列項，非場次。不含村里長、鄉鎮市長及鄉鎮市民代表。早期仍有缺漏。<a href="./register/notices.json" download>公告索引 ↓</a><a href="./election-gaps.json" download>缺項 ↓</a><a href="./election-index.json" download>目錄 JSON ↓</a></footer>`;
  document.body.append(dialog);
  dialog.showModal();
  $(".er-close").onclick = () => dialog.close();
  dialog.onclose = () => {
    version++;
    updateLink();
    dialog.remove();
  };
  const list = $("section"),
    panel = $("article"),
    form = $("form");
  const field = (name) => form.elements.namedItem(name);
  const ext = (url, label) =>
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  function ballot(r) {
    const { yes, no, invalid, eligible } = r.total;
    const valid = yes + no;
    return `<div class="er-outcome"><strong>${r.passed ? "通過" : "未通過"}</strong><span>同意占有效票 ${percent(yes, valid)}</span></div>
      <div class="er-share"><i style="width:${percent(yes, valid)}"></i></div>
      <dl>${[
        ["同意票", yes],
        ["不同意票", no],
        ["有效票", valid],
        ["投票數", invalid == null ? null : valid + invalid],
        ["無效票", invalid],
        ["投票權人數", eligible],
      ]
        .map(([k, v]) => `<div><dt>${k}</dt><dd>${count(v)}</dd></div>`)
        .join("")}</dl>
      <p>依公告結果判定。各案門檻依當時規定，缺值以「—」表示。</p>
      ${r.ballot ? `<a class="er-action" href="./about/?ballot=${encodeURIComponent(r.ballot)}">公投詳情與分區結果 ↗</a>` : ""}`;
  }
  function allocation(r) {
    const totals = [1, 2, 3].map((i) =>
      r.allocation.reduce((sum, row) => sum + row[i], 0),
    );
    const cells = ([party, votes, list, overseas]) =>
      `<tr><td>${esc(party)}</td><td>${count(votes)}</td><td>${list}</td><td>${overseas}</td></tr>`;
    return `<div class="er-outcome"><b>${esc(r.summary)}</b></div>
      <table class="er-allocation"><thead><tr><th>政黨</th><th>候選人合計票數</th><th>不分區席次</th><th>僑選席次</th></tr></thead>
      <tbody>${r.allocation.map(cells).join("")}</tbody>
      <tfoot>${cells(["合計", ...totals])}</tfoot></table>`;
  }
  function districtTable(r, data, initial) {
    const host = $(".er-data"),
      areas = Object.keys(data);
    host.innerHTML =
      (areas.length > 1
        ? `<div class="er-tools"><input type="search" aria-label="搜尋選區或姓名" placeholder="選區或候選人"><select aria-label="選區"></select></div>`
        : "") + '<div class="er-table"></div>';
    const show = (a) => {
      updateLink(r.id, areas.length > 1 ? a : null);
      const dst = $(".er-table");
      if (!a) {
        dst.textContent = "沒有符合的選區";
        return;
      }
      const candidates = data[a],
        only = r.winnersOnly?.includes(a),
        known = candidates.filter((c) => c[3] != null),
        incomplete = known.length < candidates.length,
        hideRate = only || incomplete || r.noRates?.includes(a),
        indirect = r.kind==="間接選舉", valid = hideRate ? null : indirect ? r.poll?.[1] : known.reduce((v, c) => v + c[3], 0);
      dst.innerHTML = `<div class="er-outcome"><b>${esc(a)}</b><span>${only ? "僅列當選人" : incomplete ? `已有票數 ${known.length} / ${candidates.length} 人` : hideRate ? "有效票待核" : (indirect?"投票數（含無效票） ":"有效票 ") + count(valid)}</span></div>
        <table><thead><tr><th>${r.ordinal || only ? "序" : "號次"}</th><th>候選人</th><th>推薦政黨</th><th>得票數</th>${hideRate ? "" : "<th>得票率</th>"}</tr></thead>
        <tbody>${[...candidates]
          .sort((a, b) => (b[3] ?? -1) - (a[3] ?? -1))
          .map(
            ([no, n, p, v, s]) =>
              `<tr><td>${no}</td><td>${esc(n)} ${s === "是" ? electedMark : s === "同票" ? "同票" : ""}</td><td>${esc(p || "—")}</td><td>${count(v)}</td>${hideRate ? "" : `<td>${percent(v, valid)}</td>`}</tr>`,
          )
          .join("")}</tbody></table>
        <p>${electedMark} 當選　${only || incomplete ? "票數未齊，不計得票率。破折號表示未取得資料。" : hideRate ? "有效票分母待核。" : indirect?"比例以全部投票數（含無效票）計算。":"得票率以本選區有效票計算。"}${r.ordinal || only ? "序號依原表列名順序，非選票號次。" : ""}${candidates.some((c) => c[4] === "同票") ? "清冊列同票，抽籤結果待核。" : ""}</p>`;
    };
    if (areas.length === 1) {
      show(areas[0]);
      return;
    }
    const input = host.querySelector("input"),
      select = host.querySelector("select");
    const names = areas.map((a) =>
      normalize(a + " " + data[a].map((c) => c[1]).join(" ")),
    );
    const fill = (preferred) => {
      const q = normalize(input.value);
      const found = areas.filter((a, i) => !q || names[i].includes(q));
      select.innerHTML = options(found);
      if (found.includes(preferred)) select.value = preferred;
      show(select.value);
    };
    input.oninput = () => fill(select.value);
    select.onchange = () => show(select.value);
    fill(initial);
  }
  async function choose(r, area) {
    const seq = ++version;
    active = r;
    list.querySelector("[aria-current]")?.removeAttribute("aria-current");
    if (!r) {
      panel.innerHTML = "<h3>沒有符合的條目</h3><p>請調整條件或重設。</p>";
      updateLink("all");
      return;
    }
    list
      .querySelector('[data-row="' + CSS.escape(r.id) + '"]')
      ?.setAttribute("aria-current", "true");
    panel.scrollTop = 0;
    updateLink(r.id, area);
    panel.innerHTML = `<div class="er-meta">${r.date ? (r.date.length === 4 ? "投票年 " : "投票日 ") + r.date : "投票日待查"}　${r.published ? "公告 " + r.published : ""}　${r.kind}</div>
      <h3>${esc(r.workbench?.title || r.name)}</h3>
      <a class="archive-workbench-link" href="./explore/?contest=${encodeURIComponent(r.id)}">在分析台查看 ↗</a>
      <div class="er-data">${
        r.total
          ? ballot(r)
          : r.parts ? "讀取中…" : r.local
            ? `<div class="er-outcome"><b>${count(r.districts)} 選區</b><span>${count(r.count)} 筆參選資料</span></div>
        ${r.local.map((id) => `<a class="er-action" href="./explore/?mode=history&amp;archive=${id}&amp;archive-year=${r.date.slice(0, 4)}">${esc(r.local.length > 1 ? r.labels[r.local.indexOf(id)] : "查看各選區原始票數")} ↗</a>`).join(" ")}`
            : r.allocation
              ? allocation(r)
              : r.count
                ? "讀取中…"
                : `<p>${r.missing ? "公告索引未附得票檔案，待補票數。" : r.published ? "投票明細尚待核對，請查閱公告原件。" : "已核對投票事件，尚缺得票明細。"}</p>`
      }</div>
      ${r.note ? `<p>${esc(r.note)}</p>` : ""}
      ${r.pollSummary ? `<p>選舉人數 ${count(r.pollSummary.eligible)} · 投票數 ${count(r.pollSummary.cast)} · 投票率 ${percent(r.pollSummary.cast, r.pollSummary.eligible)}</p>` : Number.isFinite(r.reportedTurnout) ? `<p>官方公布投票率 ${r.reportedTurnout.toFixed(2)}%</p>` : ""}
      ${r.poll ? `<p>選舉人數 ${count(r.poll[0])} · 投票數 ${count(r.poll[1])} · 無效票 ${count(r.poll[2])} · 投票率 ${percent(r.poll[1], r.poll[0])}</p>` : ""}
      <nav>${ext(r.source, r.mirror ? "政大典藏選舉資料" : r.local ? "中選會選舉目錄" : "原始來源")} ${r.extra ? ext(r.extra, esc(r.extraLabel || "補充來源")) : ""} ${(r.references || []).map(([url, label]) => ext(url, esc(label))).join(" ")} ${r.file ? `<a href="./register/${r.file}" download>選區 JSON ↓</a>` : ""}</nav>`;
    if (r.votes || r.file || r.parts) {
      try {
        const data = r.parts ? Object.fromEntries((await Promise.all([r,...records.filter(item=>item.id===r.rerun)].map(item=>loadElectionContests(ctx.loadJSON,item)))).flat()
          .map(row=>[row.county,row.candidates.map(c=>[c.ballot,c.name,c.party,c.votes,c.elected?"是":""])])) : r.votes || (await load(r.file));
        if (seq === version) districtTable(r, data, area);
      } catch {
        if (seq === version)
          $(".er-data").textContent = "無法載入得票明細，請重新選取。";
      }
    }
  }
  function render() {
    list.innerHTML =
      matches
        .slice(0, limit)
        .map(
          (r) =>
            `<button data-row="${esc(r.id)}"${r === active ? ' aria-current="true"' : ""}><time>${r.date || "公告 " + r.published}</time><span>${esc(r.workbench?.title || r.name)}</span><small>${r.status}</small></button>`,
        )
        .join("") +
      (matches.length > limit ? "<button data-more>繼續顯示 ↓</button>" : "");
  }
  function filter(target, area) {
    const [q, year, kind, status] = ["q", "year", "kind", "level"].map(
      (k) => field(k).value,
    );
    const tokens = q.trim().split(/\s+/).map(normalize);
    matches = records.filter(
      (r) =>
        (!kind || r.kind === kind) &&
        (!status || r.status === status) &&
        (r.date || r.published).startsWith(year) &&
        tokens.every((t) => r.search.includes(t)),
    );
    $("output").textContent = count(matches.length) + " 條";
    const idx = matches.findIndex((r) => r.id === target);
    limit = Math.max(80, idx + 1);
    render();
    list.scrollTop = 0;
    choose(matches[idx] || matches[0], area);
    if (idx > 0)
      list.querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
  }
  list.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-more")) {
      limit += 100;
      render();
      return;
    }
    choose(matches.find((r) => r.id === button.dataset.row));
  };
  form.onsubmit = (e) => e.preventDefault();
  form.oninput = () => filter(active?.id, url.searchParams.get("district"));
  form.onreset = () => queueMicrotask(() => filter());
  try {
    const all = await ctx.electionIndex();
    const requested=all.find(r=>r.parts?.some(p=>p.id===url.searchParams.get("register")));
    if(requested) url.searchParams.set("register",requested.id);
    if (!dialog.open) return;
    records = all.map((r) => ({
      ...r,
      search: normalize(
        [
          r.date || r.published,
          r.kind,
          r.workbench.title, ...r.workbench.areas, r.name,
          r.summary || "",
          r.section || "",
          ...(r.allocation || []).map(([party]) => party),
          ...Object.values(r.votes || {})
            .flat()
            .map((c) => c[1]),
        ].join(" "),
      ),
    }));
    field("year").insertAdjacentHTML(
      "beforeend",
      options([
        ...new Set(records.map((r) => (r.date || r.published).slice(0, 4))),
      ]),
    );
    for (const key of ["q", "year", "kind", "level"]) {
      const value = url.searchParams.get("reg-" + key);
      if (value) field(key).value = value;
    }
    const target = url.searchParams.get("register");
    filter(target, url.searchParams.get("district"));
    if (target && target !== "all" && !all.some(r=>r.id===target)) {
      choose(null);
      panel.innerHTML = "<h3>此項目未列入目前收錄範圍</h3><p>請從目錄另選。</p>";
    }
  } catch (e) {
    $("output").textContent = "讀取失敗";
    panel.textContent = "請重新開啟目錄。";
    console.error(e);
  }
}
