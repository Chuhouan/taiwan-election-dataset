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
        '<svg class="home-mini-chart" viewBox="0 0 240 82" role="img" aria-label="' +
          esc(label) +
          '">' +
          content +
          "</svg>",
      );
    return link;
  }
  const close = highlights.closest?.[0]?.[1];
  if (close) {
    const cs = close.candidates.slice(0, 2),
      ends = cs.map((c) => (c.votes / close.total) * 200),
      gap = ((cs[0].votes - cs[1].votes) / close.total) * 100;
    mini(
      "closest",
      ctx.areaName(close, true) + "前兩名得票率",
      cs
        .map(
          (c, i) =>
            `<rect x="0" y="${i * 27 + 3}" width="${ends[i]}" height="9" rx="2" fill="${ctx.color(c.party)}"/><text x="130" y="${i * 27 + 12}">${esc(c.name)} ${ctx.pct((c.votes / close.total) * 100)}</text>`,
        )
        .join("") +
        `<g class="mini-detail mini-gap"><path d="M${ends[0]},8V51H${ends[1]}V35" stroke="var(--accent)" fill="none"/><text x="0" y="77">兩人相差 ${gap.toFixed(2)} 個百分點</text></g>`,
    );
  }
  const balanced = highlights.questions?.balanced;
  if (balanced?.candidates) {
    const candidates = ctx
        .national()
        .candidates.map((c) =>
          balanced.candidates.find((row) => row.name === c.name),
        ),
      [a, b, c] = candidates.map((c) => c.share / 100);
    const x = 35 * a + 3 * b + 67 * c,
      y = a + 57 * b + 57 * c;
    mini(
      "distribution",
      balanced.name + "三位候選人得票組合",
      `<path d="M35 1L3 57H67Z" fill="none" stroke="var(--line)"/><circle class="mini-balanced" cx="${x}" cy="${y}" r="4" fill="var(--accent)"/><circle class="mini-detail" cx="${x}" cy="${y}" r="8" fill="none" stroke="var(--accent)"/>` +
        candidates
          .map(
            (candidate, i) =>
              `<text x="90" y="${12 + i * 20}" fill="${ctx.color(candidate.party)}">${esc(candidate.name)} ${ctx.pct(candidate.share)}</text>`,
          )
          .join("") +
        '<text x="0" y="77">每點一鄉鎮 · 三人占比合計 100%</text>',
    );
  }
  const largest = Object.values(ctx.records)
    .filter((r) => r.county !== "00000" && r.town === "000")
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
  const votes = mini(
    "votes",
    "有效票最多的五個縣市；圓面積與有效票成正比",
    largest
      .map(
        (r, i) =>
          `<circle class="mini-vote-dot" data-mini-region="${ctx.keyOf(r)}" cx="${22 + i * 47}" cy="25" r="${20 * Math.sqrt(r.total / largest[0].total)}" fill="${ctx.color(r.candidates[0].party)}" fill-opacity=".7"><title>${esc(ctx.areaName(r, true))} · ${ctx.fmt(r.total)} 有效票</title></circle><text x="${22 + i * 47}" y="59" text-anchor="middle">${esc(ctx.areaName(r).slice(0, 2))}</text>`,
      )
      .join("") +
      '<text class="mini-vote-reading" x="0" y="80">前五縣市 · 移到圓查看票數</text>',
  );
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
        "前五縣市 · 移到圓查看票數";
    });
  }
  const change = highlights.questions?.largestChange;
  if (change) {
    const link = mini(
      "history",
      change.name + "民進黨得票率：2020與2024原值",
      `<path class="mini-change-line" d="M20 ${55 - change.before * 0.5}L215 ${55 - change.after * 0.5}" fill="none" stroke="var(--accent)" stroke-width="2"/>` +
        [change.before, change.after]
          .map(
            (value, i) =>
              `<circle cx="${20 + i * 195}" cy="${55 - value * 0.5}" r="4" fill="var(--accent)"/><text x="${i ? 235 : 0}" y="11" text-anchor="${i ? "end" : "start"}">${2020 + i * 4} · ${ctx.pct(value)}</text>`,
          )
          .join("") +
        `<text class="mini-detail" x="120" y="77" text-anchor="middle">2024 − 2020：${ctx.sign(change.after - change.before)} 個百分點</text>`,
    );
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
