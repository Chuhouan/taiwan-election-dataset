import { test, expect } from "@playwright/test";

test.use({channel:"chrome",reducedMotion:"reduce"});

test("explicit city searches cannot pick the county instead", async ({page}) => {
  await page.goto("/explore/?e=mayor_2022&l=county");
  const scope=page.locator("#scope-summary"), search=page.locator("#search");
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  const rerun=/嘉[義义]市[採采] 12\.18 重行[結结]果/;
  await expect(scope).toContainText(rerun);
  for (const q of ["嘉义市","嘉義市"]) {
    await search.fill(q);
    await expect(page.locator("#search-results")).toContainText("12 月 18 日");
    await search.press("Enter");
    await expect(page).not.toHaveURL(/[?&]r=/);
  }
  await search.fill("嘉義縣");
  await search.press("Enter");
  expect(errors).toEqual([]);
  await expect(page).toHaveURL(/r=10010%2F000/);
  await expect(page.locator("#plate-numbers")).toContainText(/嘉[義义][縣县]/);
  await expect(scope).toContainText("22／22");
  await expect(page.locator("#zoom-value")).toHaveText("1.0×");
  await page.locator(".election-lookup").click();
  await page.locator('.picker-results [data-picker-id="president"]').click();
  await expect(page.locator("#election")).toHaveValue("president");
  await expect(scope).not.toContainText(rerun);
});

test("filtered inset totals and key agree with the analysis scope", async ({page}) => {
  await page.goto("/explore/?mode=filter&f-candidate=柯文哲&f-share=30&f-turnout=70&f-margin=5");
  await expect(page.locator("#scope-summary")).toContainText("24／368");
  await expect(page.locator(".inset-summary")).toHaveText(Array(3).fill("0 符合 · 已排除"));
  await expect(page.locator("#legend .key-excluded")).toBeVisible();
  await expect(page.locator("#product-condition-status")).toContainText("1,896,160");
  await page.locator("#filter-reset").click();
  await expect(page.locator(".inset-summary").first()).toContainText("%");
  await expect(page.locator("#legend .key-excluded")).toHaveCount(0);
});

test("historical boundaries and missing denominators remain explicit", async ({page}) => {
  await page.goto("/explore/?e=president_2004&l=town&r=10014%2F020&inspect=1");
  await expect(page.locator("#scope-summary")).toContainText("現行範圍定位");
  await expect(page.locator("#detail-stats")).toContainText("7,579");
  await page.goto("/explore/?e=partylist_2008&l=town&r=10014%2F020&inspect=1");
  await expect(page.locator("#scope-summary")).toContainText("未提供投票人數與投票率");
  await expect(page.locator("#detail-result .result-caption")).toContainText("政黨");
  await expect(page.locator("#national-turnout")).toHaveText("—");
  await expect(page.locator("#detail-note")).not.toContainText("投票 0");
});

for (const [width,height] of [[1280,720],[1440,900]]) {
  test("fixed bubble readings and returning to the map at "+width, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.goto("/explore/?chart=bubble&bubble-layout=geo&l=town");
    await expect(page.locator(".bubble-unit")).toHaveCount(368);
    const point=page.locator('.bubble-unit[data-region-key="63000/010"] .unit-shape');
    const box=await point.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await expect(page.locator(".bubble-reading")).toContainText("松山區");
    await expect(page.locator("#map-tooltip")).toBeHidden();
    await page.locator('button[data-chart="map"]').click();
    await expect(page.locator(".town-geometries .geo").first()).toBeVisible();
    await expect(page.locator("#metric-mode")).toBeVisible();
  });

  for(const [query,selector,key,name] of [
    ["scatter&distribution=scatter",".scatter-dot","63000/010","松山區"],
    ["ternary",".ternary-dot","63000/060","大同區"],
    ["ternary&ternary-focus=0",".ternary-dot","63000/060","大同區"]
  ]) test("overlapping points resolve by projected center "+width+" "+query, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.goto("/explore/?l=town&mode=chart&chart="+query);
    await expect(page.locator(selector)).toHaveCount(368);
    await page.evaluate(()=>document.fonts.ready);
    await expect(page.locator('.map-workspace[data-layout-ready="true"]')).toBeVisible();
    await expect(page.locator("#scatter [data-region-key]").first()).toBeVisible();
    await page.locator("#scatter").evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
    const info=await page.locator(selector).evaluateAll((points,key)=>{
      let visible=0,target,failed=[];
      for(const p of points){
        const r=p.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        const hits=p.resolvePoint(x,y);
        if(!hits.includes(p)) continue;
        visible++;
        if(!document.elementFromPoint(x,y)?.matches(".scatter-dot,.ternary-dot,.ternary-extreme"))failed.push(p.dataset.regionKey);
        if(p.dataset.regionKey===key)target={x,y};
      }
      return {target,visible,failed};
    },key);
    expect(info.failed).toEqual([]);
    expect(info.visible).toBe(query==="ternary"?Number(await page.locator("#scatter").getAttribute("data-visible-count")):368);
    await page.mouse.move(info.target.x,info.target.y);
    await expect(page.locator("#linked-reading")).toContainText(name);
    await page.mouse.click(info.target.x,info.target.y);
    await page.mouse.move(0,0);
    const inspected = page.locator("#inspection-status-slot .scope-pin");
    await expect(inspected).toContainText(name);
    await page.setViewportSize({width:width-12,height});
    await expect(page.locator(".map-workspace[data-layout-ready=true]")).toBeVisible();
    await expect(inspected).toContainText(name);
    await inspected.click();
    await expect(inspected).toHaveCount(0);
    await expect(page.locator("#scope-summary")).toContainText("368／368");
  });
}

test("coincident scatter centers offer both districts without changing the range", async ({page})=>{
  await page.goto("/explore/?l=town&mode=chart&chart=scatter&distribution=scatter");
  await expect(page.locator(".scatter-dot")).toHaveCount(368);
  await expect(page.locator("#scatter [data-region-key]").first()).toBeVisible();
  await page.locator("#scatter").evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
  // Only move a mark in this browser fixture. Both records retain their real identities.
  const target=await page.locator(".scatter-dot").evaluateAll(points=>{
    const a=points.find(p=>p.dataset.regionKey==="63000/010");
    const b=points.find(p=>p.dataset.regionKey==="63000/060");
    for(const axis of ["cx","cy"]) b.setAttribute(axis,a.getAttribute(axis));
    const r=a.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  });
  await page.mouse.click(target.x,target.y);
  const choices=page.locator(".point-choices button");
  await expect(choices).toHaveCount(2);
  await expect(choices.filter({hasText:"松山區"})).toBeVisible();
  await choices.filter({hasText:"大同區"}).click();
  await expect(page.locator("#inspection-status-slot .scope-pin")).toContainText("大同區");
  await expect(page.locator("#scope-summary")).toContainText("368／368");
});
