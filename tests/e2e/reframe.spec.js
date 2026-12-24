import {test,expect} from "@playwright/test";
test.use({channel:"chrome",viewport:{width:1280,height:720},reducedMotion:"reduce"});
test("send a histogram interval to the map explicitly, preserving the cohort",async({page})=>{
  await page.goto("/explore/?chart=scatter&l=town&distribution=histogram");
  await page.locator('.histogram-bin[data-count="78"]').click();
  await expect(page.locator(".interval-readout")).toContainText("35%–40% · 78 / 368");
  await page.locator(".hist-map").click();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#scope-summary")).toContainText("78／368");
  await expect(page.locator(".plate-valid")).toContainText("4,446,631");
  await page.reload();
  await expect(page.locator(".plate-valid")).toContainText("4,446,631");
});
test("switch map styles and restore a compatible metric on return",async({page})=>{
  await page.goto("/explore/?l=town");
  const pick = key=>page.locator('[data-map-style="'+key+'"]').click();
  await pick("symbols");
  await page.locator("#metric-mode").selectOption("turnout");
  await expect(page.locator(".vote-symbol")).toHaveCount(368);
  await expect(page.locator(".plate-lead")).toContainText("投票率");
  await pick("dots");
  await expect(page.locator("#metric-mode")).not.toBeVisible();
  await page.reload();
  await pick("area");
  await expect(page.locator("#metric-mode")).toHaveValue("turnout");
  await pick("symbols");
  await expect(page.locator("#metric-mode")).toHaveValue("turnout");
});
test("town inspection leaves map frame and statistics fixed",async({page})=>{
  for(const width of [1100,1280,1440,1920]){
    await page.setViewportSize({width,height:width<=1280?720:900});
    await page.goto("/explore/?l=town");
    await expect(page.locator("#map .geo").first()).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    const before=await page.locator("#map").boundingBox();
    await page.locator("#search").fill("西屯");
    await page.locator("#search-results button").first().click();
    await expect(page.locator("#plate-numbers header")).toContainText(/西屯/);
    await expect(page.locator("#scope-summary")).toContainText("368／368");
    expect(await page.locator("#map").boundingBox()).toEqual(before);
    await page.locator("#inspection-status-slot button").click();
    expect(await page.locator("#map").boundingBox()).toEqual(before);
  }
});
test("map and distribution do not lose data on a compact screen",async({page})=>{
  await page.goto("/explore/?chart=scatter&distribution=box&l=town");
  await expect(page.locator(".county-box")).toHaveCount(22);
  await page.goto("/explore/?referendum=1");
  await page.locator('[data-rf-view=map]').click();
  await expect(page.locator(".rf-map svg").first()).toBeInViewport({ratio:.95});
  await page.locator(".rf-rule summary").click();
  await expect(page.locator(".rf-criterion")).toBeVisible();
});
test("catalogue search covers names and empty states in the full tab",async({page})=>{
  await page.goto("/");
  await page.locator(".index-modes button").last().click();
  await expect(page.locator(".index-modes button").last()).toHaveCSS("color","rgb(16, 47, 69)");
  const input=page.locator(".cover-index-scroll input");
  await input.fill("2022");
  const hits=page.locator(".cover-index-list a:visible");
  await expect(hits.first()).toBeVisible();
  expect(await hits.locator("time").evaluateAll(nodes=>nodes.every(n=>n.dateTime.startsWith("2022")))).toBe(true);
  await input.fill("XXXXXX");
  await expect(page.locator(".cover-index-list output")).toBeVisible();
  await input.fill("");
  await expect(hits).toHaveCount(292);
  const scroller=page.locator(".cover-index-scroll");
  await scroller.evaluate(el=>el.scrollTop=666);
  await page.goto("/explore/?l=town");
  await page.goto("/");
  await expect(page.locator(".index-modes button").last()).toHaveAttribute("aria-pressed","true");
  await expect.poll(()=>scroller.evaluate(el=>el.scrollTop)).toBeGreaterThan(640);
});

test("return to the same reading position in a long comparison",async({page})=>{
  await page.goto("/explore/?view=compare&l=town");
  await expect(page.locator("#ac-total")).toContainText("368");
  await page.evaluate(()=>window.scrollTo({top:1200,behavior:"instant"}));
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(1200);
  await page.locator("#ac-back").click();
  await expect(page.locator("#map")).toBeVisible();
  await page.locator('[data-workspace=compare]:visible').first().click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(1200);
});
test("both 2024 seat views use the same geometry and party order",async({page})=>{
  const coordinates=async selector=>{
    const seats=page.locator(selector);
    await expect(seats).toHaveCount(113);
    return seats.evaluateAll(nodes=>{
      const x=nodes.map(n=>n.cx.baseVal.value), y=nodes.map(n=>n.cy.baseVal.value);
      const margin=Math.min(...x), width=Math.max(...x)-margin, bottom=Math.max(...y);
      return nodes.map((n,i)=>[Math.round((x[i]-margin)*1000/width),Math.round((bottom-y[i])*1000/width),getComputedStyle(n).fill]);
    });
  };
  await page.goto("/explore/?e=legislator&results=1&chamber=1");
  const first=await coordinates(".hem-dots circle");
  await page.selectOption("#hem-order","kind");
  await page.locator("#hem-reset").click();
  await expect(page.locator("#hem-order")).toHaveValue("party");
  await page.goto("/explore/?e=legislator&chart=small");
  const second=await coordinates("#scatter circle.seat-dot");
  expect(second.filter((s,i)=>s[2]!==first[i][2] || Math.abs(s[0]-first[i][0])>1 || Math.abs(s[1]-first[i][1])>1)).toEqual([]);
});

test("north arrow stays clear of the summary in every map style on a short desktop",async({page})=>{
  await page.goto("/explore/?l=town");
  for(const style of ["area","symbols","margin","dots","peaks"]){
    await page.locator('[data-map-style="'+style+'"]').click();
    const compass=page.locator("#map .north-mark");
    await expect(compass).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>{
      const arrow=document.querySelector("#map .north-mark")?.getBoundingClientRect();
      const title=document.querySelector("#plate-numbers header")?.getBoundingClientRect();
      return arrow?.height && title?.height ? title.top - arrow.bottom : 0;
    })).toBeGreaterThan(10);
  }
});

test("the 1994 provincial council uses its own counties in both result browsers",async({page})=>{
  await page.goto("/explore/?e=catalog-965dd1723f99ad9dfd4ab25c946533d0");
  const districts=page.locator("#poll-list [data-row]");
  await expect(districts).toHaveCount(21);
  await expect(districts.first()).toContainText(/[臺台]北[縣县]/);
  await expect(districts.first()).toContainText("周慧瑛");
  await expect(districts.nth(1)).toContainText(/宜[蘭兰][縣县]/);
  await districts.nth(1).click();
  await expect(page.locator("#poll-detail")).toContainText(/[劉刘]守成/);
  await page.goto("/explore/?mode=history&archive=a71d8278c977a66&archive-year=1994&archive-county=01002");
  await expect(page.locator("#archive-detail h3")).toHaveText(/宜[蘭兰][縣县]/);
  await expect(page.locator("#archive-detail")).toContainText("232,350");
  await expect(page.locator("#archive-contests button")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#archive-detail h3")).toHaveText(/宜[蘭兰][縣县]/);
});

test("asynchronous map marks finish after a reload and a rapid style change",async({page})=>{
  await page.goto("/explore/?l=town&map-encoding=dots");
  const image=page.locator("#map .art-marks image[data-count]");
  await expect(image).toHaveAttribute("data-count",/^[1-9]\d{4,}$/,{timeout:15000});
  await expect(page.locator(".map-drawing-state")).toHaveCount(0);
  await expect(page.locator("#legend .map-overlay-key")).toBeVisible();
  await expect(page.locator("#chart-guide-encoding")).not.toBeVisible();
  await page.reload();
  await page.locator('[data-map-style=peaks]').click();
  await expect(page.locator("#map .art-marks path").first()).toBeVisible({timeout:10000});
  await expect(page.locator(".map-drawing-state")).toHaveCount(0);
  await expect(image).toHaveCount(0);
  await page.locator('[data-map-style=area]').click();
  await expect(page.locator("#map .art-marks")).toHaveCount(0);
});

test("source details keep raw records behind a disclosure and omit out-of-scope elections",async({page})=>{
  await page.goto("/explore/?l=town");
  await expect(page.locator("#analysis-status")).toContainText(/地[圖图]/);
  await expect(page.locator("#analysis-status")).not.toContainText(/地[圖图]地[圖图]/);
  await page.locator(".workspace-more summary:visible").first().click();
  await page.locator("#source-badge").click();
  await expect(page.locator("#evidence-search")).toHaveValue("");
  await expect(page.locator("#evidence-dataset")).toHaveValue("president:2024:county");
  await page.locator("#evidence-search").fill("president:1996:county");
  await expect(page.locator("#evidence-dataset option")).toHaveCount(1);
  const detail=page.locator("#evidence-detail");
  await expect(detail).toContainText(/整[縣县]市/);
  expect(await detail.innerText()).not.toContain("SHA-256");
  await detail.locator("summary").click();
  expect(await detail.innerText()).toContain("SHA-256");
  await page.locator("#evidence-search").fill("");
  await expect(page.locator("#evidence-dataset option")).not.toHaveCount(0);
  expect((await page.locator("#evidence-dataset option").allTextContents()).filter(x=>/村里[長长]|[鄉乡][鎮镇]市[長长]/.test(x))).toEqual([]);
});
