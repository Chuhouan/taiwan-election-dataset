import { arc as arcShape, rollups } from "d3";
import "../styles/v6-parliament.css";
import { partyIcon } from "../ui/party-emblems.js";
import { candidatePortrait } from "../ui/candidate-portraits.js";
import { electedMark } from "../ui/elected-mark.js";
import { placeTip } from "../ui/plot-tip.js";
import { seatLayout } from "../charts/seat-layout.js";
/** Explicit module installer; dependencies are supplied by the application context. */
export function install(ctx) {
  Object.assign(ctx, {
    loadParliamentData,
    renderElectedMember,
    seatInFocus,
    drawSeatArc,
    presentParliament,
    serializeSeatRoute,
    parseSeatRoute,
    presentParliamentDetail,
    download,
    serializeMemberRoute,
    parseMemberRoute,
  });
  ctx.parliamentData = null;
  ctx.parliamentLoadPromise = null;
  ctx.fullParliament = true;
  ctx.selectedMember = "";
  ctx.seatFocus = "all";
  const trial = new Set();
  document.body.dataset.parliamentState = "idle";
  function loadParliamentData() {
    if (ctx.parliamentData) return Promise.resolve(ctx.parliamentData);
    if (!ctx.parliamentLoadPromise) {
      document.body.dataset.parliamentState = "loading";
      ctx.parliamentLoadPromise = Promise.all([
        ctx.loadJSON("parliament.json"),
        ctx.loadJSON("parliament-history.json").catch(() => null),
      ])
        .then(([d, history]) => {
          ctx.previousParliament = history?.terms.find(term => term.year === 2020);
          ctx.parliamentData = d;
          document.body.dataset.parliamentState = "ready";
          return d;
        })
        .catch((error) => {
          ctx.parliamentLoadPromise = null;
          document.body.dataset.parliamentState = "error";
          throw error;
        });
    }
    return ctx.parliamentLoadPromise;
  }
  function renderElectedMember(member) {
    const list = member.kind === "不分區";
    renderMemberHeading(member.name, member.party);
    ctx.$("#detail-scope").textContent = "2024 · " + member.kind;
    ctx.$("#detail-stats").innerHTML =
      '<div class="detail-stat"><small>政黨</small><strong>' +
      ctx.esc(member.party) +
      '</strong></div><div class="detail-stat"><small>' +
      (list ? "原始名單順位" : "候選人票數") +
      "</small><strong>" +
      (list ? member.rank : ctx.fmt(member.votes)) +
      "</strong></div>";
    ctx.$("#detail-result").innerHTML =
      '<div class="member-detail"><b>' +
      ctx.esc(member.kind) +
      "</b>" +
      (list
        ? "<p>政黨票 " +
          ctx.fmt(member.partyVotes) +
          "／" +
          ctx.fmt(member.partyValidVotes) +
          " 有效票（" +
          ctx.pct(member.partyVoteShare) +
          "）。該黨獲配 " +
          member.partyListSeats +
          " 個不分區席次。</p><p>政黨票屬於政黨，不記作這位名單候選人的個人票。</p>"
        : "<p>候選人有效票占比 " +
          ctx.pct(member.voteShare) +
          " · 得票名次 " +
          (member.voteRank || "—") +
          "</p><p>投票 " +
          ctx.fmt(member.cast) +
          "／選舉人 " +
          ctx.fmt(member.eligible) +
          "（" +
          ctx.pct((member.cast / member.eligible) * 100) +
          "）。" +
          ctx.fmt(member.validVotes) +
          " 張有效票。</p><p>" +
          (member.kind.includes("原住民")
            ? "本類別選出3席"
            : "本區域選區選出1席") +
          "；當選標記依中選會。</p>") +
      '<a href="https://web.cec.gov.tw/central/article/41421" target="_blank" rel="noopener">中選會當選公告 ↗</a></div>';
    ctx.$("#detail-chart").innerHTML = "";
    ctx.$("#detail-note").textContent =
      "2024.01.13選舉最終結果與名單；不是現任委員名單。";
    ctx.$("#export-scope").options[1].disabled = false;
  }
  function renderMemberHeading(name, party) {
    ctx.$("#detail-title").innerHTML = '<span class="parliament-member-heading">' +
      candidatePortrait(name, "legislator") + '<span>' +
      partyIcon(party, "legislator") + ctx.esc(name) + electedMark + '</span></span>';
  }
  ctx
    .$(".map-workspace")
    .insertAdjacentHTML(
      "beforeend",
      '<div id="seat-mode-control" class="relative-control" hidden><label for="seat-mode">席次範圍</label><select id="seat-mode"><option value="full">完整113席</option><option value="regional">區域73席</option></select></div>',
    );
  ctx
    .$("#seat-mode-control")
    .insertAdjacentHTML(
      "beforeend",
      '<label id="seat-focus-label">聚焦類型<select id="seat-focus"><option value="all">全部席次</option><option value="區域">區域73席</option><option value="不分區">不分區34席</option><option value="原住民">原住民6席</option></select></label>',
    );
  ctx.$("#seat-mode-control").insertAdjacentHTML("beforeend",
    '<label id="seat-order-label">排列<select id="seat-order"><option value="party">依政黨</option><option value="kind">依席次類別</option></select></label>');
  ctx.$("#seat-order").onchange = () => {
    if (ctx.fullParliament && ctx.parliamentData) {
      ctx.drawSeatArc();
      ctx.updateHash();
    }
  };
  ctx.$("#seat-focus").onchange = (ev) => {
    ctx.seatFocus = ev.target.value;
    ctx.selectedMember = "";
    ctx.state.key = "";
    ctx.lastDetail = "";
    ctx.updateUI();
  };
  function seatInFocus(m) {
    return (
      ctx.seatFocus === "all" ||
      (ctx.seatFocus === "原住民"
        ? m.kind.includes("原住民")
        : m.kind === ctx.seatFocus)
    );
  }
  ctx.$("#seat-mode").onchange = () => {
    ctx.fullParliament = ctx.$("#seat-mode").value === "full";
    if (!ctx.fullParliament) {
      ctx.selectedMember = "";
      ctx.lastDetail = "";
    }
    ctx.updateUI();
  };

  // Split each row into two wings. There are exactly 57 seats on the
  // left of the central threshold, with an aisle clear of all hit targets.
  function chamber(width, height, regional = false) {
    const counts = regional ? [10, 13, 15, 17, 18] : [15, 19, 23, 26, 30];
    const left = [8, 9, 12, 13, 15];
    const radius = Math.min(width / 2.32, (height - 74) / 1.11);
    const cx = width / 2, cy = (height + 1.11 * radius) / 2 + 8;
    const slots = [];
    counts.forEach((count, row) => {
      const r = radius * (.48 + row * .13);
      if (regional) {
        for (let i = 0; i < count; i++) {
          const angle = Math.PI - (i + .5) * Math.PI / count;
          slots.push({angle,x:cx + r*Math.cos(angle),y:cy - r*Math.sin(angle)});
        }
        return;
      }
      [left[row], count - left[row]].forEach((n, wing) => {
        const gap = Math.asin(radius * .061 / r);
        for (let i = 0; i < n; i++) {
          const a = i / (n-1) * (Math.PI / 2 - gap);
          const angle = wing ? a : Math.PI - a;
          slots.push({angle, x:cx + r*Math.cos(angle), y:cy - r*Math.sin(angle)});
        }
      });
    });
    return {cx, cy, radius, slots:slots.sort((a,b) => b.angle - a.angle)};
  }
  function chamberDrawing(svg, layout, groups, total) {
    const {cx,cy,radius} = layout;
    const group = svg.insert("g", ":first-child").attr("class","chamber-architecture")
      .attr("pointer-events","none").attr("transform","translate(" + cx + "," + cy + ")");
    const arc = arcShape().startAngle(-Math.PI/2).endAngle(Math.PI/2);
    for (let i=0;i<5;i++) {
      const r = (.48 + i*.13) * radius;
      group.append("path").attr("d",arc.innerRadius(r-radius*.052).outerRadius(r+radius*.052)())
        .attr("fill","var(--v6-ink)").attr("fill-opacity",.038);
    }
    for (const k of [.398,1.067]) {
      group.append("path").attr("d",arc.innerRadius(k*radius).outerRadius(k*radius+1)())
        .attr("fill","var(--v6-ink)").attr("fill-opacity",.27);
    }
    let count = 0;
    groups.forEach(([color,n]) => {
      const start = count/total;
      count += n;
      group.append("path").attr("fill",color).attr("d",arc.innerRadius(1.082*radius)
        .outerRadius(1.098*radius).startAngle((start-.5)*Math.PI+.005).endAngle((count/total-.5)*Math.PI-.005)());
    });
  }
  function regionalDrawing() {
    const svg = ctx.d3.select("#scatter"), dots = svg.selectAll(".seat-dot");
    if (dots.size() !== 73) return;
    const {width,height} = svg.node().viewBox.baseVal;
    const wide = width >= 920;
    const layout = chamber(wide ? width * .68 : width, height, true);
    const {cx,cy,radius,slots} = layout;
    const counts = rollups(dots.data(), values => values.length, d => ctx.color(ctx.winner(d.r).party));
    chamberDrawing(svg, layout, counts, 73);
    if (wide) {
      const summary = rollups(dots.data(), rows => rows.length, d => ctx.winner(d.r).party);
      ctx.$("#legend").innerHTML = '<div class="legend-title">區域立委<small>73 席</small></div><div class="legend-parties">' +
        summary.map(([party,n]) => '<span class="regional-count"><em class="seat-party-name">' +
          partyIcon(party) + ctx.esc(party) + '</em><b>' + n + ' <small>席</small></b><i class="chamber-scale" style="--share:' +
          (100*n/73) + '%;--party:' + ctx.color(party) + '"></i></span>').join("") +
        '</div><div class="regional-scope">僅計區域選區，未含不分區及原住民席次。</div>';
      ctx.$$("#legend .regional-count").forEach((node,i) => {
        node.onpointerenter = () => dots.classed("seat-muted",d => ctx.winner(d.r).party !== summary[i][0]);
        node.onpointerleave = () => dots.classed("seat-muted",false);
      });
    }
    dots.attr("cx",(_,i)=>slots[i].x).attr("cy",(_,i)=>slots[i].y).attr("r",radius*.046)
      .attr("stroke",d => d.key === ctx.state.key ? "var(--v6-ink)" : "none");
    svg.select(".seat-total").attr("x",cx).attr("y",cy-radius*.16).style("font-size",Math.min(44,radius*.13)+"px");
    svg.select(".small-name").attr("x",cx).attr("y",cy-radius*.06).style("font-size",Math.min(14,radius*.045)+"px");
  }
  function drawSeatArc() {
    if (!ctx.fullParliament) {
      ctx.drawRegionalSeatArc();
      if (ctx.goToProductMode && innerWidth >= 1024) regionalDrawing();
      return;
    }
    if (!ctx.parliamentData) {
      const host = ctx.chartDimensions(),
        svg = ctx.d3
          .select("#scatter")
          .attr("viewBox", `0 0 ${host.width} ${host.height}`)
          .attr("aria-label", "完整113席資料載入中");
      svg.selectAll("*").remove();
      svg
        .append("text")
        .attr("x", host.width / 2)
        .attr("y", host.height / 2)
        .attr("text-anchor", "middle")
        .attr("font-size", 15)
        .attr("fill", "#687d89")
        .text("載入完整113席當選名單…");
      return;
    }
    const host = ctx.chartDimensions(),
      cw = Math.max(300, host.width),
      ch = Math.max(350, host.height),
      svg = ctx.d3.select("#scatter").attr("viewBox", `0 0 ${cw} ${ch}`);
    const desktop = !!ctx.goToProductMode && innerWidth >= 1024;
    const savedSeats = svg.selectAll(".seat-dot[data-member-id]").nodes();
    const from = new Map(savedSeats.map(node => [node.dataset.memberId, node.__data__]));
    for (const node of savedSeats) node.remove();
    svg.selectAll("*").remove();
    for (const node of savedSeats) svg.node().append(node);
    const order = ["民進黨", "民眾黨", "國民黨", "無黨籍"],
      rs = ctx.parliamentData.members
        .slice()
        .sort((a, b) => order.indexOf(a.party) - order.indexOf(b.party));
    const wide = cw >= 920 && desktop;
    const byKind = desktop && ctx.$("#seat-order").value === "kind";
    const section = d => d.kind.includes("原住民") ? "原住民" : d.kind;
    const kinds = ["區域","不分區","原住民"];
    if (byKind) rs.sort((a,b) => kinds.indexOf(section(a)) - kinds.indexOf(section(b)));
    const plotWidth = wide ? cw * .68 : cw;
    const layout = desktop ? chamber(plotWidth,ch) : seatLayout(
      plotWidth, ch, Math.max(ctx.goToProductMode ? 12 : 170, ctx.chartToolsBottom()), [15,19,23,26,30]);
    const {radius,cx,cy,slots} = layout;
    if (desktop) chamberDrawing(svg, layout, byKind ?
      kinds.map((kind,i)=>[["#647985","#9faaa6","#aa734a"][i],rs.filter(d=>section(d)===kind).length]) :
      order.map(p=>[ctx.color(p), ctx.parliamentData.counts[p]]), 113);
    const isSelected = (d) =>
      d.id === ctx.selectedMember ||
      (d.kind === "區域" &&
        ctx.state.key === d.county + ":" + d.district + "/000");
    const nodes = rs.map((m, i) => ({ ...m, ...slots[i] }));
    const circles = svg
      .selectAll(".seat-dot")
      .data(nodes, (d) => d.id)
      .join("circle")
      .attr("class", "seat-dot")
      .attr("data-member-id", (d) => d.id)
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", desktop ? radius * .043 : Math.max(4, Math.min(14, radius / 26)))
      .attr("fill", d => ctx.color(d.party))
      .attr("fill-opacity", d => ctx.seatInFocus(d) ? 1 : .16)
      .attr("stroke", (d) => desktop
        ? isSelected(d) ? "var(--v6-ink)" : !ctx.seatInFocus(d) || d.kind === "區域" ? "none" : d.kind === "不分區" ? "var(--v6-paper)" : "var(--v6-accent)"
        : isSelected(d)
          ? "#172331"
          : !ctx.seatInFocus(d)
            ? "#c5ced5"
            : d.kind === "不分區"
              ? "#fff"
              : d.kind === "區域"
                ? "#172331"
                : "#956b33",
      )
      .attr("stroke-width", (d) =>
        isSelected(d) ? 3 : d.kind.includes("原住民") ? 2.5 : desktop ? 2 : 1,
      )
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (d) => d.name + " " + d.party + " " + d.kind);
    circles
      .classed("selected", isSelected)
      .attr("data-seat-kind", (d) => d.kind);
    if (desktop) svg.append("g").attr("pointer-events","none").attr("class","list-seat-rims")
      .selectAll("circle").data(nodes.filter(d => d.kind === "不分區" && ctx.seatInFocus(d)))
      .join("circle").attr("cx", d=>d.x).attr("cy", d=>d.y).attr("r", radius*.043)
      .attr("fill","none").attr("stroke",d=>ctx.color(d.party)).attr("stroke-width",1.25);
    const animateOrder = desktop && from.size && svg.attr("data-chamber-order") !== String(byKind) &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches;
    function moveSeat(d) {
        const before = from.get(d.id);
        if (!before) return;
        this.getAnimations().forEach(a => a.cancel());
        this.animate([{transform:"translate("+(before.x-d.x)+"px,"+(before.y-d.y)+"px)"},{transform:"none"}],
          {duration:420,easing:"cubic-bezier(.2,.7,.16,1)"});
    }
    svg.attr("data-chamber-order",String(byKind));
    const topSeatEdge = ctx.d3.min(nodes, d => d.y) - Number(circles.attr("r")) - 1.5;
    svg.append("text")
      .attr("class", "seat-majority-label")
      .attr("pointer-events", "none")
      .attr("x", cx)
      .attr("y", desktop ? Math.max(15,cy-radius*1.098-9) : topSeatEdge - 10)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .attr("fill", "var(--accent)")
      .text("過半門檻 57 席");
    svg
      .insert("g", ".seat-dot")
      .selectAll("circle")
      .data(nodes)
      .join("circle")
      .attr("class", "seat-hit-area")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", desktop ? Math.max(10, radius * .05) : 12)
      .attr("fill", "transparent")
      .attr("aria-hidden", "true");
    if (animateOrder) svg.selectAll(".seat-dot,.seat-hit-area,.list-seat-rims circle").each(moveSeat);
    function detail(m) {
      document.body.classList.remove("detail-closed");
      ctx.$("#detail-toggle").setAttribute("aria-expanded", "true");
      if (m.kind === "區域") {
        ctx.selectedMember = "";
        ctx.selectRegion(m.county + ":" + m.district + "/000", false);
        return;
      }
      ctx.selectedMember = m.id;
      ctx.state.key = "";
      ctx.updateUI();
      ctx.renderElectedMember(m);
      ctx.updateHash();
    }

    svg
      .selectAll(".seat-dot,.seat-hit-area")
      .on("click", (_, d) => detail(d))
      .on("keydown", (ev, d) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          detail(d);
        }
      })
      .on("pointermove", (ev, d) => {
        const tip = ctx.$("#map-tooltip");
        if (!tip.hidden && tip.dataset.place === String(d.id))
          return placeTip(tip,ev,d);
        tip.hidden = false;
        tip.classList.add("plot-reading");
        const total = ctx.parliamentData.counts[d.party] || 0;
        const prior = ctx.previousParliament?.parties.find(party => party.party === d.party)?.seats || 0;
        const delta = total - prior;
        const change = ctx.previousParliament ? "較上屆 " + (delta > 0 ? "+" : "") + delta + " 席" : "無可比數據";
        tip.innerHTML =
          '<div class="tip-place">' +
          partyIcon(d.party) + ctx.esc(d.name) +
          "</div><div>" +
          ctx.esc(d.party) +
          " · " +
          ctx.esc(d.kind) +
          "</div><div>本屆 " + total + " 席 · " + change + "</div><div>" +
          (total >= 57 ? "達全院過半門檻" : "距全院過半 " + (57 - total) + " 席") + "</div>";
        placeTip(tip,ev,d);
      })
      .on("pointerleave", () => (ctx.$("#map-tooltip").hidden = true));
    const chosen = nodes.find(isSelected);
    const selection = svg.append("g").attr("pointer-events", "none");
    const centerName = chosen ? chosen.name : ctx.seatFocus === "all" ? "無單一政黨過半" :
      ctx.seatFocus + " " + nodes.filter(ctx.seatInFocus).length + " 席";
    if (desktop) selection.append("text").attr("class","chamber-count")
      .attr("x",cx).attr("y",cy - radius*.221).attr("text-anchor","middle")
      .attr("font-size",radius*.145).text("113");

    selection
      .append("text")
      .attr("class", "seat-selection-title")
      .attr("x", cx)
      .attr("y", cy - radius*.092)
      .attr("text-anchor", "middle")
      .attr("font-size", Math.min(27,radius*.073,radius*.64/centerName.length))
      .attr("font-weight", 600)
      .attr("fill", "#263f50")
      .text(centerName);
    selection
      .append("text")
      .attr("class", "seat-selection-subtitle")
      .attr("x", cx)
      .attr("y", cy - radius*.009)
      .attr("text-anchor", "middle")
      .attr("font-size", 13)
      .attr("fill", "#536575")
      .text(
        chosen ? chosen.party + " · " + chosen.kind : "第 11 屆立法院",
      );
    if (desktop) {
      const title = selection.select(".seat-selection-title");
      const subtitle = selection.select(".seat-selection-subtitle");
      const original = [title.text(),subtitle.text()];
      const preview = (name, detail) => {
        title.attr("font-size", Math.min(27,radius*.073,radius*.64/name.length)).text(name);
        subtitle.attr("font-size", Math.min(13,radius*.65/detail.length)).text(detail);
      };
      svg.selectAll(".seat-dot,.seat-hit-area")
        .on("pointerenter.seat", (_,d) => preview(d.name, d.party + " · " + d.kind))
        .on("pointerleave.seat", () => preview(...original));
    }
    ctx.$("#legend").innerHTML =
      '<div class="legend-title">2024當選席次 · 當選時政黨</div><div class="legend-parties">' +
      order
        .map((p) => {
          const seats = ctx.parliamentData.counts[p];
          const prior = ctx.previousParliament?.parties.find(party => party.party === p)?.seats || 0;
          const delta = seats - prior;
          const reading = "本屆 " + seats + " 席 · " + (ctx.previousParliament
            ? "上屆 " + prior + " 席，增減 " + (delta > 0 ? "+" : "") + delta + " 席"
            : "無可比數據") + " · " + (seats >= 57 ? "達全院過半" : "距全院過半 " + (57 - seats) + " 席");
          return '<span data-seat-party="' + ctx.esc(p) + '" title="' + ctx.esc(reading) + '"><i style="background:' +
            ctx.color(p) +
            '"></i>' +
            '<em class="seat-party-name">' + partyIcon(p) + ctx.esc(p) + "</em><b>" + seats + " <small>席</small></b>" +
            (wide ? '<small class="chamber-gap">差 ' + (57-seats) + ' 席過半</small><i class="chamber-scale" style="--share:' + seats / 57 * 100 + '%;--party:' + ctx.color(p) + '"></i>' : "") + "</span>";
        })
        .join("") +
      '</div><div class="seat-types-key"><span data-seat-kind-key="區域"><i class="seat-kind-regional"></i>區域73</span><span data-seat-kind-key="不分區"><i class="seat-kind-list"></i>不分區34</span><span data-seat-kind-key="原住民"><i class="seat-kind-indigenous"></i>原住民6</span></div><div class="legend-foot">每點一名2024當選人，非實際座次；57席為完整113席的過半門檻。</div>';
    if (desktop) {
      const legend = ctx.$("#legend");
      const title = legend.querySelector(".legend-title");
      title.textContent = "當選時政黨";
      if (wide) title.insertAdjacentHTML("beforeend", "<small>橫條終點為過半門檻</small>");
      if (wide && ctx.seatFocus === "all") {
        const parties = legend.querySelectorAll("[data-seat-party]");
        const line = document.createElement("div");
        line.className = "seat-sum";
        line.innerHTML = '<output aria-live="polite"></output><button type="button">清除</button>';
        legend.append(line);
        function calculate() {
          legend.querySelector(".seat-hover-reading")?.remove();
          svg.selectAll(".seat-dot").classed("seat-peer",false).classed("seat-muted",false);
          const seats = nodes.filter(d => trial.has(d.party)).length;
          for (const p of parties) p.setAttribute("aria-pressed", String(trial.has(p.dataset.seatParty)));
          svg.selectAll(".seat-dot,.list-seat-rims circle")
            .classed("seat-trial-off", d => trial.size > 0 && !trial.has(d.party));
          line.querySelector("button").disabled = !trial.size;
          line.querySelector("output").textContent = !trial.size
            ? "點選政黨，試算合計席次"
            : "試算 " + seats + " 席 · " + (seats < 57 ? "距過半 " + (57-seats) + " 席" : seats === 57 ? "達過半門檻" : "超出門檻 " + (seats-57) + " 席");
        }
        line.querySelector("button").onclick = () => { trial.clear(); calculate(); };
        for (const p of parties) {
          p.role = "button";
          p.tabIndex = 0;
          p.onclick = () => {
            const key = p.dataset.seatParty;
            if (trial.has(key)) trial.delete(key); else trial.add(key);
            calculate();
          };
          p.onkeydown = e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.click(); }
          };
        }
        calculate();
      } else trial.clear();
      legend.querySelectorAll("[data-seat-kind-key]").forEach(button => {
        button.role = "button";
        button.tabIndex = 0;
        button.title = "聚焦此類席次，再次點選取消";
        button.setAttribute("aria-pressed", String(ctx.seatFocus === button.dataset.seatKindKey));
        button.onclick = () => {
          const input = ctx.$("#seat-focus");
          input.value = ctx.seatFocus === button.dataset.seatKindKey ? "all" : button.dataset.seatKindKey;
          input.dispatchEvent(new Event("change",{bubbles:true}));
        };
        button.onkeydown = event => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            button.click();
          }
        };
      });
    }
    ctx.$("#finding").classList.remove("selection-active");
    ctx.$("#finding").textContent =
      ctx.seatFocus === "all"
        ? "國民黨52席、民進黨51席、民眾黨8席、無黨籍2席；各黨均未單獨達到57席。"
        : "聚焦" +
          ctx.seatFocus +
          " " +
          ctx.parliamentData.members.filter(ctx.seatInFocus).length +
          "席；灰色為其他類型。國會摘要和57席過半門檻仍以113席為分母。";
    ctx.$("#view-description").textContent =
      "完整113席 · 點選查看當選人與席次類別";
  }
  function presentParliament() {
    const awaiting =
      ctx.isLeg() &&
      ctx.state.chart === "small" &&
      ctx.fullParliament &&
      !ctx.parliamentData;
    ctx.$("#download").disabled = awaiting;
    if (awaiting) {
      ctx.$("#scope-summary").textContent = "完整113席 · 載入中";
      ctx.$("#finding").classList.remove("selection-active");
    ctx.$("#finding").textContent = "正在載入國會當選名單與席次類別。";
      if (!ctx.parliamentLoadPromise)
        ctx
          .loadParliamentData()
          .then(() => {
            if (ctx.data && ctx.isLeg() && ctx.state.chart === "small")
              ctx.updateUI();
          })
          .catch(() => {
            if (!ctx.isLeg() || ctx.state.chart !== "small") return;
            ctx.$("#seat-mode").value = "regional";
            ctx.fullParliament = false;
            ctx.toast("完整國會名單載入失敗，已切換區域73席");
            ctx.updateUI();
          });
    }
    ctx.$("#seat-mode-control").hidden =
      !ctx.isLeg() || ctx.state.chart !== "small";
    if (ctx.isLeg()) ctx.renderNational();
    if (
      ctx.isLeg() &&
      ctx.state.chart === "small" &&
      ctx.fullParliament &&
      ctx.parliamentData
    ) {
      ctx.$("#scope-summary").textContent = "完整立法院 · 113席";
      ctx.$("#finding").classList.remove("selection-active");
    ctx.$("#finding").textContent =
        "國民黨52席、民進黨51席、民眾黨8席、無黨籍2席；各黨均未單獨達到57席。";
      ctx.$("#score-title").textContent = "全國 · 完整國會";
      ctx.$("#national-scores").innerHTML = Object.entries(
        ctx.parliamentData.counts,
      )
        .sort((a, b) => b[1] - a[1])
        .map(
          ([p, n]) =>
            '<div class="national-card"><span class="score-name"><i style="background:' +
            ctx.color(p) +
            '"></i>' +
            p +
            '</span><span class="score-main"><strong>' +
            n +
            "<em>席</em></strong></span></div>",
        )
        .join("");
      ctx.$("#national-turnout").textContent = "57 / 113";
      ctx.$(".national-turnout small").textContent = "過半門檻 / 全部席次";
    } else ctx.$(".national-turnout small").textContent = "全國投票率";
  }
  function serializeSeatRoute(p) {
    if (!ctx.fullParliament) p.set("seats", "regional");
    if (ctx.seatFocus !== "all") p.set("seat-focus", ctx.seatFocus);
    if (ctx.isLeg() && ctx.state.chart === "small" && ctx.fullParliament && ctx.$("#seat-order").value === "kind")
      p.set("seat-order", "kind");
  }
  function parseSeatRoute(p) {
    ctx.fullParliament = p.get("seats") !== "regional";
    ctx.$("#seat-mode").value = ctx.fullParliament ? "full" : "regional";
    ctx.$("#seat-order").value = p.get("seat-order") === "kind" ? "kind" : "party";
    const focus = p.get("seat-focus");
    ctx.seatFocus = ["區域", "不分區", "原住民"].includes(focus)
      ? focus
      : "all";
    ctx.$("#seat-focus").value = ctx.seatFocus;
  }
  function presentParliamentDetail() {
    const active =
      ctx.isLeg() &&
      ctx.state.chart === "small" &&
      ctx.fullParliament &&
      ctx.parliamentData;
    document.body.classList.toggle("full-parliament", !!active);
    if (active && !ctx.state.key) {
      ctx.$("#detail-scope").textContent = "2024.01.13 · 完整國會當選";
      ctx.$("#detail-title").textContent = "113席";
      ctx.$("#detail-stats").innerHTML =
        '<div class="detail-stat"><small>過半門檻</small><strong>57 席</strong></div><div class="detail-stat"><small>席次類別</small><strong>73 / 34 / 6</strong></div>';
      const candidates = Object.entries(ctx.parliamentData.counts)
        .sort((a, b) => b[1] - a[1])
        .map(([party, votes]) => ({
          party,
          name: party,
          votes,
          share: (votes / 113) * 100,
        }));
      ctx.$("#detail-result").innerHTML = ctx.resultCandidates(
        { candidates },
        true,
      );
      ctx.$("#detail-chart").innerHTML = "";
      ctx.$("#detail-note").textContent =
        "區域73、不分區34、原住民6 · 當選時政黨歸屬";
    }
    ctx.$("#seat-focus-label").hidden = !active;
    ctx.$("#seat-order-label").hidden = !active;
    if (active && ctx.seatFocus !== "all") {
      const n = ctx.parliamentData.members.filter(ctx.seatInFocus).length;
      ctx.$("#scope-summary").textContent =
        "完整113席 · 聚焦" + ctx.seatFocus + " " + n + "席";
      ctx.$("#finding").classList.remove("selection-active");
    ctx.$("#finding").textContent =
        "聚焦" +
        ctx.seatFocus +
        " " +
        n +
        "席；灰色為其他類型。全國摘要與57席過半門檻仍以完整113席為分母。";
    }
    const member = active
      ? ctx.parliamentData.members.find((m) => m.id === ctx.selectedMember)
      : null;
    if (member) ctx.renderElectedMember(member);
    else if (ctx.isLeg() && ctx.state.chart === "small" && ctx.state.key) {
      const winner = ctx.records[ctx.state.key]?.candidates?.find(candidate => candidate.elected) ??
        ctx.records[ctx.state.key]?.candidates?.[0];
      if (winner) renderMemberHeading(winner.name, winner.party);
    }
  }

  function download(onlySelection = false) {
    const member =
      ctx.isLeg() &&
      ctx.parliamentData?.members.find((m) => m.id === ctx.selectedMember);
    if (
      member &&
      (onlySelection || ctx.$("#export-scope").value === "selected")
    ) {
      ctx.csvTable(
        [
          "姓名",
          "政黨",
          "席次類別",
          "原始名單順位",
          "候選人票數",
          "候選人得票率",
          "政黨票數",
          "政黨票得票率",
          "資料來源",
        ],
        [
          [
            member.name,
            member.party,
            member.kind,
            member.rank || "",
            member.votes ?? "",
            member.voteShare ?? "",
            member.partyVotes ?? "",
            member.partyVoteShare ?? "",
            "CEC 2024 final",
          ],
        ],
        "臺灣2024-當選人-" + member.name + ".csv",
      );
      return;
    }
    if (
      !(
        ctx.isLeg() &&
        ctx.state.chart === "small" &&
        ctx.fullParliament &&
        ctx.parliamentData
      ) ||
      onlySelection ||
      ctx.$("#export-scope").value === "selected"
    ) {
      ctx.downloadRegionResults(onlySelection);
      return;
    }
    const rows = [
      [
        "選舉日期",
        "當選人ID",
        "姓名",
        "當選時政黨",
        "席次類別",
        "名單順位",
        "縣市代碼",
        "選區",
        "候選人票數",
        "候選人得票率",
        "政黨票數",
        "政黨票得票率",
        "資料來源",
      ],
      ...ctx.parliamentData.members
        .filter(
          (m) => ctx.$("#export-scope").value === "all" || ctx.seatInFocus(m),
        )
        .map((m) => [
          "2024-01-13",
          m.id,
          m.name,
          m.party,
          m.kind,
          m.rank || "",
          m.county || "",
          m.district || "",
          m.votes ?? "",
          m.voteShare ?? "",
          m.partyVotes ?? "",
          m.partyVoteShare ?? "",
          "CEC 2024 final",
        ]),
    ];
    if (__ATLAS_MAINLAND__) rows[0] = rows[0].map(ctx.editionText);
    const csv =
      "\ufeff" +
      rows
        .map((r) =>
          r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n");
    ctx.saveBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      "臺灣2024-" +
        (ctx.$("#export-scope").value === "all" || ctx.seatFocus === "all"
          ? "完整113席"
          : ctx.seatFocus) +
        "當選名單.csv",
    );
    ctx.toast("已匯出目前範圍的當選名單");
  }
  function serializeMemberRoute(p) {
    if (ctx.isLeg() && ctx.fullParliament && ctx.selectedMember)
      p.set("member", ctx.selectedMember);
  }
  function parseMemberRoute(p) {
    const requested = p.get("member") || "";
    ctx.selectedMember =
      ctx.isLeg() &&
      ctx.state.chart === "small" &&
      ctx.fullParliament &&
      !ctx.state.key
        ? requested
        : "";
  }
}
