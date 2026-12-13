export function installGroupOnboarding(ctx) {
  const groupButtons = { a: ctx.$("#group-a"), b: ctx.$("#group-b") };
  ctx.presentGroupOnboarding = (a, b, national) => {
    const host = ctx.$("#group-results"), phase = !a.count && !b.count ? "empty" : a.count && b.count ? "complete" : "partial";
    host.dataset.phase = phase;
    ctx.$("#groups-panel > p").textContent = "下一次點選將加入或移出 " + ctx.activeGroup.toUpperCase() + " 組。每地限一組，統計範圍不變。";
    ctx.$(".group-names").hidden = !a.count && !b.count;
    ctx.$("#groups-export").parentElement.hidden = phase === "empty";
    const visible = new Set(ctx.scoped().map(ctx.keyOf));
    const cards = ["a", "b"].map((g) => {
      const result = g === "a" ? a : b, hidden = ctx.groupSelection[g].filter((key) => !visible.has(key)).length;
      return '<div class="group-step group-step-' + g + '"><span>' + (g === "a" ? "01" : "02") + '</span><div><b>' +
        ctx.esc(ctx.groupNames?.[g] || g.toUpperCase() + " 組") + '</b><p>' + result.count + ' 地區 · 有效票 ' + ctx.fmt(result.total) +
        '</p><small>' + (hidden ? '其中 ' + hidden + ' 個目前被篩選隱藏；組統計仍包含它們' :
          result.count ? '票數加總後計算比率' : '選擇編輯此組，再在圖上點選地區') + '</small></div><button type="button" data-group-start="' + g + '">' +
        (ctx.activeGroup === g ? '正在編輯' : '編輯此組') + '</button></div>';
    }).join("");
    host.insertAdjacentHTML("afterbegin", '<div class="group-onboarding">' + cards + '</div>');
    host.querySelector(".group-table").hidden = phase === "empty";
    if (phase === "partial") {
      const column = a.count ? 2 : 1;
      for (const row of host.querySelectorAll(".group-table tr")) {
        row.children[column].hidden = true;
        row.children[3].hidden = true;
      }
    }
    if (phase !== "empty") ctx.renderGroupChart(a, b, national);
    host.prepend(host.querySelector(".group-onboarding"));
    for (const slot of host.querySelectorAll("[data-group-start]")) {
      const group = slot.dataset.groupStart, button = groupButtons[group];
      button.textContent = (ctx.activeGroup === group ? "正在編輯 " : "編輯 ") + group.toUpperCase() + " 組";
      slot.replaceWith(button);
    }
  };
}
