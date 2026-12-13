import { animateMotion } from "../core/motion.js";

export function installHomeMiniatures(ctx, highlights, exploreURL) {
  const $ = ctx.$,
    esc = ctx.esc;
  function mini(card, label, content) {
    const link = $('[data-home-discover="' + card + '"]');
    link.querySelector(".home-mini-chart")?.remove();
    link
      .querySelector("strong")
      .insertAdjacentHTML(
        "afterend",
        '<svg class="home-mini-chart" viewBox="0 0 260 142" role="img" aria-label="' +
          esc(label) +
          '">' +
          content +
          "</svg>",
      );
    return link;
  }
  const close = highlights.closest?.[0]?.[1];
  if (close) {
    const cs = close.candidates.slice(0, 2);
    const gap = ((cs[0].votes - cs[1].votes) / close.total) * 100;
    const x = share => share * 254;
    mini("closest", ctx.areaName(close, true) + "前兩名得票率",
      cs.map((c,i) => {
        const y = 28 + i * 51, rate = c.votes / close.total;
        return `<g transform="translate(3 ${y})">
          <text class="mini-label" y="-5">${esc(c.name)}</text>
          <text class="mini-number" x="254" y="-5" text-anchor="end">${ctx.pct(rate * 100)}</text>
          <rect y="5" width="254" height="10" fill="var(--line-soft)"/>
          <rect class="mini-ink-bar" y="5" width="${x(rate)}" height="10" fill="${ctx.color(c.party)}"/>
          <path d="M63.5 5v10M127 5v10M190.5 5v10" stroke="var(--paper)" stroke-width="1.5"/>
        </g>`;
      }).join("") +
      `<g class="mini-detail mini-gap"><path d="M3 117H32" stroke="var(--accent)"/><text x="42" y="122">只差 ${gap.toFixed(2)} 個百分點</text></g>`);
  }
  const balanced = highlights.questions?.balanced;
  if (balanced?.candidates) {
    const candidates = ctx
        .national()
        .candidates.map((c) =>
          balanced.candidates.find((row) => row.name === c.name),
        ),
      [a, b, c] = candidates.map((c) => c.share / 100);
    const x = 130*a + 69*b + 191*c, y = 19*a + 124*(b+c);
    const point = (i,j,k) => [130*i + 69*j + 191*k,19*i + 124*(j+k)].join(" ");
    const mesh = [0.25,.5,.75].map(t => {
      const q=1-t;
      return "M"+point(t,q,0)+"L"+point(t,0,q)+"M"+point(q,t,0)+"L"+point(0,t,q)+"M"+point(q,0,t)+"L"+point(0,q,t);
    }).join("");
    mini("distribution", balanced.name + "三位候選人得票組合",
      `<path d="M130 19L69 124H191Z" fill="var(--surface-canvas)" stroke="var(--line)"/>
       ${["M130 19L99.5 71.5L130 89L160.5 71.5Z","M69 124L99.5 71.5L130 89V124Z","M191 124L160.5 71.5L130 89V124Z"].map((d,i)=>`<path d="${d}" fill="${ctx.color(candidates[i].party)}" fill-opacity=".16"/>`).join("")}
       <path d="${mesh}" stroke="var(--ink)" opacity=".2" stroke-width=".8" fill="none"/>
       <circle cx="${x}" cy="${y}" r="14" fill="var(--paper)" opacity=".7"/>
       <circle class="mini-balanced" cx="${x}" cy="${y}" r="4" fill="var(--accent)"/>
       <circle class="mini-detail" cx="${x}" cy="${y}" r="10" fill="none" stroke="var(--accent)"/>` +
      candidates.map((c,i) => {
        const tx=[152,1,259][i], ty=[14,90,90][i];
        return `<g text-anchor="${i===2?"end":"start"}">
          <text x="${tx}" y="${ty}" class="mini-label" style="fill:${ctx.color(c.party)}">${esc(c.name)}</text>
          <text x="${tx}" y="${ty+21}" class="mini-number">${ctx.pct(c.share)}</text>
        </g>`;
      }).join(""));
  }
  const largest = Object.values(ctx.records)
    .filter((r) => r.county !== "00000" && r.town === "000")
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
  const votes = mini(
    "votes",
    "有效票最多的五個縣市；圓面積與有效票成正比",
    `<path d="M3 77H257" stroke="var(--line)" stroke-width="1.25"/>`+
    largest.map((r,i)=>{
      const radius = 25 * Math.sqrt(r.total / largest[0].total), cx=27+i*52;
      return `<circle class="mini-vote-dot" data-mini-region="${ctx.keyOf(r)}" cx="${cx}" cy="${77-radius}" r="${radius}" fill="${ctx.color(r.candidates[0].party)}" fill-opacity=".76"><title>${esc(ctx.areaName(r, true))} · ${ctx.fmt(r.total)} 有效票</title></circle>
        <text class="mini-label" x="${cx}" y="98" text-anchor="middle">${esc(ctx.areaName(r).slice(0,2))}</text>`;
    }).join("") + '<text class="mini-vote-reading" x="130" y="130" text-anchor="middle">圓面積＝有效票 · 前五縣市</text>');
  votes.href = exploreURL("chart", {
    chart: "bubble",
    l: "county",
    r: null,
    c: null,
    inspect: null,
    selection: null,
    detail: "0",
  });
  $("#home-map-votes").href = votes.href;
  for (const circle of votes.querySelectorAll(".mini-vote-dot")) {
    circle.addEventListener("pointerenter", () => {
      const r = ctx.records[circle.dataset.miniRegion];
      votes.querySelector(".mini-vote-reading").textContent =
        ctx.areaName(r, true) + " · " + ctx.fmt(r.total) + " 有效票";
    });
    circle.addEventListener("pointerleave", () => {
      votes.querySelector(".mini-vote-reading").textContent =
        "圓面積＝有效票 · 前五縣市";
    });
  }
  const change = highlights.questions?.largestChange;
  if (change) {
    const y = value => 105 - value*.96;
    const link = mini("history", change.name + "民進黨得票率：2020與2024原值",
      `<defs><linearGradient id="mini-slope" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".24"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".01"/></linearGradient></defs>
       <path d="M9 ${y(change.before)}L251 ${y(change.after)}V105H9Z" fill="url(#mini-slope)"/>
       <path d="M9 105H251M9 81H251M9 57H251" stroke="var(--line)" stroke-dasharray="2 3"/>
       <path class="mini-change-line" d="M9 ${y(change.before)}L251 ${y(change.after)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`+
       [change.before,change.after].map((v,i)=>`<circle cx="${9 + i * 242}" cy="${y(v)}" r="5" fill="var(--accent)"/>
       <g text-anchor="${i?"end":"start"}"><text class="mini-number" x="${i?256:4}" y="${y(v)-14}">${ctx.pct(v)}</text><text class="mini-year" x="${i?256:4}" y="130">${2020+4*i}</text></g>`).join(""));
    link.href = exploreURL("history", {
      "history-region": "swipe",
      "history-a": "2020",
      "history-b": "2024",
      "history-metric": "dpp",
      "history-county": change.code,
    });
  }
  for (const link of ctx.$$(".home-discover-grid > a")) {
    link.addEventListener("pointerenter", () => {
      const point = link.querySelector(".mini-balanced"),
        line = link.querySelector(".mini-change-line");
      if (point)
        animateMotion(
          point,
          "mini-balanced",
          [{ opacity: 0.6 }, { opacity: 1 }],
          "panel",
        );
      if (line) {
        const length = line.getTotalLength();
        animateMotion(
          line,
          "mini-history",
          [
            { strokeDasharray: `${length}`, strokeDashoffset: length },
            { strokeDasharray: `${length}`, strokeDashoffset: 0 },
          ],
          "data",
        );
      }
    });
  }
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          animateMotion(
            entry.target,
            "finding",
            [{ opacity: 0.2 }, { opacity: 1 }],
            "data",
          );
          entry.target
            .querySelectorAll(".mini-vote-dot")
            .forEach((circle, i) =>
              animateMotion(
                circle,
                "mini-votes",
                [{ opacity: 0 }, { opacity: 1 }],
                "data",
                { delay: i * 65, fill: "backwards" },
              ),
            );
          reveal.unobserve(entry.target);
        }
    },
    { threshold: 0.25 },
  );
  for (const svg of ctx.$$(".home-mini-chart")) reveal.observe(svg);
}
