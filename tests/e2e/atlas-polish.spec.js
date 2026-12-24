import { test, expect } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

async function open(page, query) {
  await page.goto("/explore/?" + query);
  await expect(page.locator("#chart-question")).toBeVisible({timeout:15000});
}

for (const [width,height] of [[1280,720],[1440,900],[1920,1080]]) {
  test("bubble centers identify their own district at " + width, async ({page}) => {
    await page.setViewportSize({width,height});
    await open(page,"chart=bubble&l=town");
    await expect(page.locator("#bubble-layout")).toHaveValue("geo");
    await page.locator("#bubble-layout").selectOption("county");
    await expect(page.locator(".bubble-unit")).toHaveCount(368);
    for (const layout of ["tall","fit","geo","pack","rank","group"]) {
      if (layout === "tall" || layout === "fit") {
        await page.locator("#bubble-canvas").selectOption(layout);
      } else if (layout === "geo" || layout === "pack") {
        await page.locator("#bubble-layout").selectOption(layout);
      } else {
        const button = page.locator(layout === "rank" ? "#bubble-ranking" : "#bubble-party");
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed","true");
        await expect(page.locator(".bubble-rank-row")).toHaveCount(368);
      }
      await page.locator("#map-host").evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await expect.poll(()=>page.evaluate(()=>{
        const units = [...document.querySelectorAll(".bubble-unit")];
        if (units.length !== 368) return ["loading"];
        // Check every mark in the tall canvas as well as the single-screen layouts.
        const hit = new Set();
        for (let top=0; top<=document.documentElement.scrollHeight; top+=innerHeight/2) {
          scrollTo({top,behavior:"instant"});
          for (const unit of units) {
            const rect=unit.querySelector(".unit-shape").getBoundingClientRect();
            const target=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
            if (target?.closest(".bubble-unit")===unit) hit.add(unit);
          }
        }
        scrollTo({top:0,behavior:"instant"});
        return units.filter(u=>!hit.has(u)).map(u=>u.dataset.regionKey);
      }),{message:layout}).toEqual([]);
      if (layout === "geo") {
        const metrics = await page.locator("#scatter").evaluate(svg => {
          const circles = [...svg.querySelectorAll(".bubble-unit")].map(unit => ({
            y: unit.transform.baseVal.getItem(0).matrix.f,
            radius: Number(unit.dataset.radius),
            votes: Number(unit.dataset.votes),
          }));
          const top = Math.min(...circles.map(circle => circle.y - circle.radius));
          const bottom = Math.max(...circles.map(circle => circle.y + circle.radius));
          const areaPerVote = circles[0].radius ** 2 / circles[0].votes;
          return {
            occupiedHeight: (bottom - top) / svg.viewBox.baseVal.height,
            insetCount: svg.querySelectorAll(".bubble-island-name").length,
            proportional: circles.every(circle =>
              Math.abs(circle.radius ** 2 / circle.votes - areaPerVote) < 1e-10),
          };
        });
        expect(metrics.occupiedHeight).toBeGreaterThan(.83);
        expect(metrics.insetCount).toBe(3);
        expect(metrics.proportional).toBe(true);
      }
    }
  });
}

test("county change recalculates the filtered population and restores it through reload",async({page})=>{
  await open(page,"mode=filter&f-candidate=柯文哲&f-share=30&f-turnout=70&f-margin=5");
  const scope = page.locator("#scope-summary");
  await expect(scope).toContainText("24／368");
  await page.locator("#search").fill("臺北市");
  await page.locator("#search-results button").filter({hasText:"臺北市"}).first().click();
  await expect(page.locator("#inspection-status-slot .scope-pin")).toContainText("正在查看：臺北市");
  await expect(scope).toContainText("24／368");
  await page.reload();
  await expect(scope).toContainText("24／368");
  if(!await page.locator("#inspection-use-scope").isVisible()) await page.locator("#detail-toggle").click();
  await page.locator("#inspection-use-scope").click();
  await expect(scope).toContainText("0／12");
  await expect(page.locator("#chart-question")).toHaveText("沒有符合條件的地區");
  await page.reload();
  await expect(scope).toContainText("0／12");
  await page.locator("#restore-area").click();
  await expect(scope).toContainText("24／368");
  await expect(page.locator("#product-condition-status")).toContainText("1,896,160");
});

test("rankings keep separate local contests and national party votes distinct", async({page})=>{
  await open(page,"e=mayor_2022&chart=ternary&l=county");
  await page.locator('.atlas-nav [data-workspace="compare"]').click();
  await expect(page.locator("#ac-rows [data-ac-row]")).toHaveCount(21);
  await expect(page.locator("#ac-key")).toContainText("當地前兩名");
  await page.locator("#ac-back").click();
  await expect(page.locator(".ternary-dot")).toHaveCount(0);
  await expect(page.locator("#national-scores")).toContainText("縣市");
  await open(page,"e=partylist_2024&chart=ternary");
  await page.locator('.atlas-nav [data-workspace="compare"]').click();
  await expect(page.locator("#ac-current")).not.toContainText("席");
  await expect(page.locator("#ac-current .ac-names .ac-person")).toHaveCount(16);
  await page.locator("#ac-back").click();
  await page.locator("#national-baseline > summary").click();
  const rects=await page.locator("#national-scores .national-card").evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().toJSON()));
  expect(rects.length).toBe(16);
  expect(rects.every(r=>r.width>260 && r.height>=36 && r.right<=1440 && r.bottom<=900)).toBe(true);
  await page.locator("#national-scores .national-card").first().click();
  await expect(page.locator("#national-baseline")).not.toHaveAttribute("open","");
  await expect(page.locator("#chart-question")).toContainText("民主進步黨");
});

test("historical ballots determine the axes and candidate menus",async({page})=>{
  await open(page,"e=president_2008&chart=ternary");
  await expect(page.locator(".ternary-dot")).toHaveCount(0);
  await expect(page.locator('.view-switch[data-chart="ternary"]')).toBeHidden();
  await open(page,"e=president_2012&chart=ternary");
  await expect(page.locator("#scatter")).toContainText("馬英九");
  await expect(page.locator("#scatter")).not.toContainText("賴清德");
  await page.locator("#search").fill("新竹市");
  await expect(page.locator("#search-results button span").first()).toHaveText("新竹市");
});

test("the chart, labels and finding all describe the same visible statistics",async({page})=>{
  await open(page,"chart=scatter&distribution=histogram");
  const bars=page.locator(".histogram-bin");
  await expect.poll(()=>bars.evaluateAll(ns=>ns.reduce((n,b)=>n+Number(b.dataset.count),0))).toBe(368);
  await expect(page.locator(".bin-peak")).toHaveText("78");
  await page.locator('.histogram-bin[data-count="78"]').click();
  await expect(page.locator("#scope-summary")).toContainText("78／368");
  await page.locator("#undo-range").click();
  await expect(page.locator("#scope-summary")).toContainText("368／368");
  await page.locator(".distribution-menu summary").click();
  await page.locator('[data-distribution-tab="box"]').click();
  await expect(page.locator(".box-median")).toHaveCount(22);
  await expect(page.locator("#finding")).toContainText("中間一半");
  await page.locator(".distribution-menu summary").click();
  await page.locator('[data-distribution-tab="dumbbell"]').click();
  for(const height of [720,900]){
    await page.setViewportSize({width:1440,height});
    await expect.poll(async()=>{
      const n=await page.locator(".pair-delta").count();
      return n>0 && (await page.locator("#finding").innerText()).includes("圖中 "+n+" 地區");
    }).toBe(true);
  }
  await page.locator(".distribution-menu summary").click();
  await page.locator('[data-distribution-tab="scatter"]').click();
  await page.locator("#axis-y").selectOption("votes");
  await expect(page.locator("#finding")).toContainText("有效票");
  await expect(page.locator(".marginal-rug")).toHaveCount(1);
});

test("study links restore the current question, focus and area without losing the underlying view",async({page})=>{
  await open(page,"chart=hex&study=outliers&outlier-candidate=柯文哲&r=10007/050");
  await expect(page.locator(".outlier-mark")).toHaveCount(368);
  await expect(page.locator("#outlier-rows tr")).toHaveCount(2);
  await page.locator("#outlier-method").selectOption("z");
  await page.reload();
  await expect(page.locator("#outlier-method")).toHaveValue("z");
  await page.locator("#outliers-close").click();
  await expect(page.locator("#outliers-dialog")).toBeHidden();
  expect(new URL(page.url()).searchParams.has("study")).toBeFalsy();
  expect(new URL(page.url()).searchParams.get("r")).toBe("10007/050");
  await expect(page.locator("body")).toHaveAttribute("data-chart","hex");
  await open(page,"study=contribution&contribution-a=侯友宜&contribution-view=waterfall");
  await expect(page.locator(".waterfall-bar")).toHaveCount(22);
  expect(await page.locator("#contribution-close").evaluate(e=>e.offsetWidth>120 && e.scrollHeight<=e.clientHeight)).toBeTruthy();
  await page.locator("#contribution-close").click();
  await open(page,"study=spatial&spatial-weights=queen&spatial-focus=10007/050");
  await expect(page.locator("#spatial-focus")).toHaveValue("10007/050");
  await expect(page.locator(".spatial-anchor")).toContainText("伸港鄉");
  await page.locator('[data-spatial-view="local"]').click();
  await page.locator("#local-permutations").selectOption("99");
  await page.reload();
  await expect(page.locator("#local-permutations")).toHaveValue("99");
  await expect(page.locator("#local-summary")).toContainText("queen");
  await page.locator("#spatial-close").click();
  await expect(page.locator("#spatial-dialog")).toBeHidden();
});

test("regional seat insets refer to their actual ballot and keep the camera still",async({page})=>{
  await open(page,"e=legislator&chart=map");
  await expect(page.locator(".district-geo")).toHaveCount(73);
  for (const [county,name] of [["09007","陳雪生"],["09020","陳玉珍"],["10016","楊曜"]]) {
    const panel=page.locator('.inset-scope[data-county="'+county+'"]');
    await expect(panel.locator(".inset-summary")).toContainText(name);
    await panel.evaluate(el=>el.dispatchEvent(new MouseEvent("click",{bubbles:true})));
    await expect(page.locator("#detail-result")).toContainText(name);
    expect(new URL(page.url()).searchParams.get("camera")).toBeNull();
    expect(new URL(page.url()).searchParams.get("r")).toBe(county+":01/000");
  }
  await expect(page.locator(".label-leaders line:visible")).toHaveCount(0);
});

test("candidate layers keep a pinned county, camera and stable homepage dimensions",async({page})=>{
  await page.goto("/?l=county");
  const county = page.locator('#map .county-geometries .geo[data-key="10007/000"]');
  await expect(county).toBeVisible();
  await expect(page.locator(".home-choice")).toHaveCount(3);
  const map = page.locator("#map"), before = await map.boundingBox();
  const layer = page.locator(".home-choice").nth(1);
  await county.dispatchEvent("click");
  await layer.click();
  await expect(page.locator("#home-map-title")).toContainText("侯友宜");
  await expect(page.locator(".home-observation")).toHaveAttribute("data-region","10007/000");
  expect(await map.boundingBox()).toEqual(before);
  await page.reload();
  await expect(layer).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#home-map-title")).toContainText("侯友宜");
  await page.locator(".home-reset-layer").click();
  await expect(page.locator("#home-map-title")).toHaveText("各縣市第一名");
  await expect(page.locator(".home-observation")).toHaveAttribute("data-state","pinned");
});

test("a map reading stays visible, and a party preview does not filter the scope",async({page})=>{
  await open(page,"l=county");
  const key = page.locator("#legend [data-party-preview]").first();
  await key.hover();
  await expect(page.locator("#map .party-muted").first()).toBeAttached();
  const height = (await page.locator("#map-host").boundingBox()).height;
  const county = page.locator('#map .county-geometries .geo[data-key="10007/000"]');
  await county.hover();
  await expect(page.locator("#plate-numbers")).toContainText("彰化縣");
  await expect(page.locator("#map .party-muted")).toHaveCount(0);
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await page.waitForTimeout(240);
  expect((await page.locator("#map-host").boundingBox()).height).toBe(height);
  await expect(page.locator("#plate-numbers")).toContainText("彰化縣");
});

test("dragging the divider persists a non-preset ratio without resetting the selection",async({page})=>{
  await open(page,"chart=ternary&dual=1&split=50&l=county&r=10007/000&detail=0");
  const divider = page.locator("#chart-divider");
  const rect = await divider.boundingBox(), pane = await page.locator(".map-workspace").boundingBox();
  await page.mouse.move(rect.x+8,rect.y+rect.height/2);
  await page.mouse.down();
  await page.mouse.move(rect.x+8+pane.width*.05,rect.y+rect.height/2,{steps:6});
  await expect(divider).toHaveAttribute("data-ratio","55 / 45");
  await page.mouse.up();
  await expect(page.locator("#dual-split")).toHaveValue("55");
  await page.reload();
  await expect(page.locator("#dual-split")).toHaveValue("55");
  await expect(page.locator("#linked-reading")).toContainText("彰化縣");
  await divider.dblclick();
  await expect(page.locator("#dual-split")).toHaveValue("50");
});

test("history along the curve previews, restores and commits an election",async({page})=>{
  await page.goto("/explore/?mode=history&national-history=2024");
  const point = page.locator(".history-target").nth(2);
  const detail = page.locator("#history-detail");
  await point.hover();
  await expect(detail).toHaveAttribute("data-year","2004");
  await expect(detail).toHaveAttribute("data-preview","true");
  await expect(page.locator("#history-chart")).toHaveAttribute("data-year","2024");
  await page.mouse.move(8,8);
  await expect(detail).toHaveAttribute("data-year","2024");
  await point.click();
  await expect(page.locator("#history-chart")).toHaveAttribute("data-year","2004");
  await expect(detail).toHaveAttribute("data-preview","false");
  await expect(page.locator(".knowledge-popover")).toBeHidden();
});

test("the contribution probe shares a pin between the line and the sorted evidence",async({page})=>{
  await page.goto("/explore/?study=contribution");
  const table = page.locator("#contribution-table tbody tr");
  const graphic = page.locator("#contribution-chart");
  await graphic.click();
  const pin = page.locator("#contribution-pin");
  await expect(pin).toBeVisible();
  const label = await pin.textContent();
  await table.nth(1).hover();
  await expect(table.nth(1)).toHaveClass(/reading/);
  await page.mouse.move(12,12);
  await expect(pin).toHaveText(label);
  await pin.click();
  await expect(pin).toBeHidden();
  await page.locator("#contribution-view").selectOption("waterfall");
  await graphic.hover();
  await expect(page.locator(".vote-probe")).toBeVisible();
  await expect(page.locator("#contribution-table tr.reading").first()).toBeAttached();
});

test("reading a competition interval keeps its count across hover and navigation",async({page})=>{
  await open(page,"l=town");
  await page.locator('.atlas-nav [data-workspace="compare"]').click();
  const band = page.locator("#ac-hist [data-bin]:enabled");
  await band.nth(3).click();
  const fixed = page.locator("#ac-bin-note"), text = await fixed.textContent();
  await expect(band.nth(3)).toHaveAttribute("aria-pressed","true");
  await band.first().hover();
  await expect(fixed).not.toHaveText(text);
  await page.mouse.move(12,12);
  await expect(fixed).toHaveText(text);
  await page.locator("#ac-back").click();
  await expect(page.locator("#scope-summary")).toContainText("368／368");
  await expect(page.locator(".app-header")).toBeInViewport();
});

test("docked filters leave room for dual axes, legends and the three candidate labels", async ({page}) => {
  await page.setViewportSize({width:1280,height:800});
  await open(page,"dual=1&chart=scatter&split=60&ternary-focus=1");
  if (!await page.locator("#conditions-open").isVisible()) await page.locator("#research-summary").click();
  await page.locator("#conditions-open").click();
  for(const mode of ["swarm","scatter","histogram","ecdf","box","dumbbell"]){
    await page.selectOption("#pane-chart-type", "distribution:" + mode);
    await expect.poll(()=>page.evaluate(()=>{
      const box = selector=>document.querySelector(selector).getBoundingClientRect();
      const labels = [...document.querySelectorAll("#scatter .scatter-axis text,#scatter .scatter-label")]
        .map(t=>t.getBoundingClientRect()).filter(r=>r.height>0);
      const key = [...document.querySelectorAll("#legend .legend-title,#legend .legend-parties span,#legend .legend-foot")];
      return labels.length>0 && Math.max(...labels.map(r=>r.bottom)) < box("#legend").top &&
        Math.min(...labels.map(r=>r.top)) >= box("#right-pane-head").bottom &&
        key.some(node=>node.getBoundingClientRect().height>0 && node.textContent.trim());
    }),{message:mode}).toBeTruthy();
  }
  await page.selectOption("#pane-chart-type","ternary");
  const names = page.locator(".ternary-axis-key text");
  await expect(names).toHaveCount(3);
  await expect(page.locator(".ternary-axis-key image")).toHaveCount(3);
  const edge = await page.locator("#right-pane-head").evaluate(el=>el.getBoundingClientRect().bottom);
  const labels = await names.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  for(const [i,label] of labels.entries()){
    expect(label.top).toBeGreaterThan(edge);
    if(i) expect(label.left).toBeGreaterThan(labels[i-1].right);
  }
});

test("the vote stamp and candidate emblems load from the site and follow the ballot", async ({page}) => {
  await page.goto("/");
  await expect(page.locator(".brand .atlas-sign circle")).toBeVisible();
  const favicon = await page.locator('link[rel="icon"]').evaluate(el => el.href);
  const icon = await page.request.get(favicon);
  expect(icon.ok()).toBe(true);
  expect(await icon.text()).toContain("M16 2.5v27");
  const choices = page.locator(".cover-results li");
  await expect(choices).toHaveCount(3);
  for (const [name, file] of [["賴清德", "dpp.svg"], ["侯友宜", "kmt.svg"], ["柯文哲", "tpp.svg"]]) {
    const emblem = choices.filter({hasText:name}).locator(".party-emblem");
    await expect(emblem).toHaveAttribute("src", "./party-art/" + file);
    await expect.poll(() => emblem.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }
  await open(page, "e=partylist_2024&chart=map");
  await page.locator('.atlas-nav [data-workspace="compare"]').click();
  await expect(page.locator("#ac-current .ac-names .party-emblem")).toHaveCount(16);
  await expect(page.locator("#ac-current .ac-names .ac-person").filter({hasText:"小民參政歐巴桑聯盟"})
    .locator(".party-emblem")).toHaveAttribute("src","./party-art/obs.webp");
});
