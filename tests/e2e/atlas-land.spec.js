import { expect, test } from "@playwright/test";

test.use({ channel:"chrome", reducedMotion:"reduce" });

test("the cover index separates maps, referendum records and original constituencies", async ({page}) => {
  await page.goto("/");
  const index = page.locator("#cover-index");
  await expect(index.locator("a[data-id]")).toHaveCount(17);
  expect((await index.boundingBox()).y).toBeLessThan((await page.locator(".cover-results").boundingBox()).y);
  await index.locator("[data-id=president_2000]").click();
  await expect(page.locator(".cover-results li")).toHaveCount(5);
  await expect(page.locator(".cover-results .elected-mark")).toHaveCount(1);
  await index.locator("[data-referendum]").click();
  await expect(page.locator("[data-rf-id]")).toHaveCount(29);
  await page.locator("[data-rf-catalog]").click();
  await page.selectOption("#rf-year", "2018");
  await page.locator("[data-rf-id]:visible").first().click();
  await expect(page.locator("[data-rf-id]")).toHaveCount(10);
  await expect(page.locator("[data-rf-county]")).toHaveCount(22);
  await page.locator("[data-rf-view=map]").click();
  await expect(page.locator("[data-rf-place]")).toHaveCount(22);
  await page.selectOption("#rf-metric","turnout");
  const island=page.locator("[data-rf-place]").filter({hasText:/金[門门]/});
  await island.hover();
  await expect(page.locator(".rf-inspect")).toContainText(/金[門门]/);
  await island.click();
  await expect(page.locator("[data-rf-back]")).toBeVisible();
  await expect(page.locator("[data-rf-method]")).toHaveCount(0);
  await page.locator("[data-rf-catalog]").click();
  await page.selectOption("#rf-year","2004");
  await page.locator("[data-rf-id]:visible").first().click();
  await expect(page.locator(".rf-row")).toHaveCount(25);
  await expect(page.locator("[data-rf-view=map]")).toHaveCount(0);
  await page.locator("[data-rf-catalog]").click();
  await page.selectOption("#rf-year","2009");
  await page.locator("[data-rf-id]:visible").first().click();
  await expect(page.locator(".rf-summary")).toContainText("未列");
  await page.locator(".rf-head form button").click();
  await page.locator('.atlas-nav [data-workspace="home"]').click();
  await index.locator("[data-all-polls]").click();
  await expect(page.locator(".election-picker output")).toContainText("292");
  await page.locator(".picker-close").click();
  await page.goto("/explore/?mode=history&archive=all&archive-year=all");
  await expect(page.locator(".archive-entry")).toHaveCount(144);
  await page.selectOption("#archive-office","立法委員（區域）");
  await expect(page.locator(".archive-entry")).toHaveCount(9);
  await page.selectOption("#archive-office","");
  await expect(page.locator(".archive-entry")).toHaveCount(144);
});

test("map labels clear overlays, exclude decorative overlays and preserve the stamp", async ({page})=>{
  await page.goto("/explore/?l=town&r=10009/080");
  await expect(page.locator("#plate-numbers .elected-mark")).toHaveCount(1);
  for (const [width,height] of [[1440,900],[1280,720],[1280,1000]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.locator(".geo-label.county-label:visible").count()).toBeGreaterThanOrEqual(12);
    await expect(page.locator(".geo-label.at-coast,.atlas-leaders line")).toHaveCount(0);
    await expect(page.locator(".map-graticule,.sea-cross")).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>{
      const labels=[...document.querySelectorAll(".geo-label.county-label")].filter(el=>el.getClientRects().length).map(e=>e.getBoundingClientRect());
      // The header is a transparent flex overlay across the map. Measure
      // actual title and legend text runs rather than its empty margins.
      const fixed=[document.querySelector("#atlas-plate").getBoundingClientRect()];
      for(const el of document.querySelectorAll("#legend,.stage-identity")){
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          if(!walker.currentNode.textContent.trim())continue;
          const range=document.createRange();
          range.selectNodeContents(walker.currentNode);
          fixed.push(...range.getClientRects());
        }
      }
      return labels.some((a,i)=>labels.slice(i+1).concat(fixed).some(b=>a.y<b.bottom&&a.bottom>b.y&&a.x<b.right&&a.right>b.x));
    })).toBe(false);
  }
  await expect(page.locator(".atlas-relief")).toBeVisible();
  await page.goto("/explore/?l=town&m=turnout");
  await expect(page.locator("#plate-numbers")).toBeVisible();
  await expect(page.locator("#terrain-toggle")).toBeHidden();
  await expect(page.locator(".atlas-relief")).toBeHidden();
});

test("comparison ranks deviations from a common ballot and remembers its subject", async ({page})=>{
  await page.goto("/explore/?l=county&view=compare");
  await page.selectOption("#ac-subject","柯文哲");
  await expect(page.locator(".ac-range")).toHaveCount(22);
  await expect(page.locator(".ac-row").first().locator(".ac-composition")).toContainText("+9.09");
  await expect(page.locator(".below-base").first()).toBeVisible();
  await expect(page).toHaveURL(/ac-subject=/);
  await page.reload();
  await expect(page.locator("#ac-subject")).toHaveValue("柯文哲");
  await page.goto("/explore/?e=mayor_2022&l=county&view=compare");
  await expect(page.locator(".ac-row").first()).toBeVisible();
  await expect(page.locator("#ac-subject")).toBeHidden();
});

test("historical panels mark a county without recolouring it or widening boundaries", async ({page})=>{
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10008&history-a=2020&history-b=2024&history-metric=dpp");
  await expect(page.locator(".history-locator")).toHaveCount(3);
  const areas = page.locator(".history-county-shape.selected");
  await expect(areas).toHaveCount(3);
  expect(await areas.evaluateAll(nodes=>nodes.every(n=>{
    const css=getComputedStyle(n);
    return parseFloat(css.strokeWidth)<=1 && css.stroke.startsWith("rgb") && css.stroke.includes("250") && css.filter==="none";
  }))).toBe(true);
  await page.locator('.history-county-shape[data-county="10015"]').first().click();
  await expect(page.locator('.history-county-shape.selected[data-county="10015"]')).toHaveCount(3);
});

test("shared referendum links restore the proposal, metric, county and list order", async ({page,context})=>{
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/about/?ballot=general-7&rf-view=map&rf-metric=turnout&rf-sort=asc");
  const places=page.locator("[data-rf-place]");
  await expect(places).toHaveCount(22);
  await places.filter({hasText:/金[門门]/}).click();
  await expect(page.locator("[data-rf-back]")).toBeVisible();
  // Isolate clipboard writes while exercising the actual copy control.
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{value:async text=>window.testLink=text}));
  await page.click("#rf-link");
  const copied=await page.evaluate(()=>window.testLink);
  expect(new URL(copied).searchParams.get("rf-county")).toBe("金門縣");
  const second = await context.newPage();
  await second.goto(copied);
  await expect(second.locator(".rf-context")).toContainText(/第 7 案/);
  await expect(second.locator("[data-rf-back]")).toBeVisible();
  await expect(second.locator("#rf-metric")).toHaveValue("turnout");
  await expect(second.locator("#rf-sort")).toHaveValue("asc");
  await second.locator("[data-rf-back]").click();
  await expect(second.locator("[data-rf-place]")).toHaveCount(22);
  await second.close();
});

test("city search leads to the 2022 rerun, never to the county", async ({page})=>{
  await page.goto("/explore/?e=mayor_2022&l=county");
  await expect(page.locator("#plate-numbers")).toBeVisible();
  await page.fill("#search","嘉义市");
  await page.locator("#search-results button").filter({hasText:/重行/}).click();
  await expect(page.locator("#archive-detail")).toContainText(/([黃黄]敏惠)/);
  await expect(page.locator("#archive-office-label")).toContainText(/重行/);
});
