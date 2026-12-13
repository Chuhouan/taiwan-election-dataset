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
    await expect(page.locator(".bubble-unit")).toHaveCount(368);
    for (const layout of ["bar","geo","rank","pack"]) {
      await page.locator("#bubble-layout").selectOption(layout);
      await page.locator("#map-host").evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await expect.poll(()=>page.evaluate(()=>{
        const units = [...document.querySelectorAll(".bubble-unit")];
        if (units.length !== 368) return ["loading"];
        return units.filter(unit=>{
          const rect=unit.querySelector(".unit-shape").getBoundingClientRect();
          const target=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
          return target?.closest(".bubble-unit")!==unit;
        }).map(u=>u.dataset.regionKey);
      }),{message:layout}).toEqual([]);
    }
  });
}

test("county change recalculates the filtered population and restores it through reload",async({page})=>{
  await open(page,"mode=filter&f-candidate=柯文哲&f-share=30&f-turnout=70&f-margin=5");
  const scope = page.locator("#scope-summary");
  await expect(scope).toContainText("24／368");
  await page.locator('[data-reading-county="63000"]').click();
  await expect(scope).toContainText("0／12");
  await expect(page.locator("#chart-question")).toHaveText("沒有符合條件的地區");
  await page.reload();
  await expect(scope).toContainText("0／12");
  await page.locator("#restore-area").click();
  await expect(scope).toContainText("24／368");
  await expect(page.locator("#product-condition-status")).toContainText("1,896,160");
});

test("rankings keep separate local contests and national party votes distinct", async({page})=>{
  await open(page,"e=mayor_2022&chart=ternary");
  await expect(page.locator(".mayor-list button")).toHaveCount(21);
  await expect(page.locator(".ternary-dot")).toHaveCount(0);
  await expect(page.locator("#national-scores")).toContainText("縣市");
  await open(page,"e=partylist_2024&chart=ternary");
  await expect(page.locator("#reading-results")).not.toContainText("席");
  await expect(page.locator("#reading-results .reading-result-row")).toHaveCount(16);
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
  await expect(page.locator('[data-chart="ternary"]')).toBeHidden();
  await open(page,"e=president_2012&chart=ternary");
  await expect(page.locator("#scatter")).toContainText("馬英九");
  await expect(page.locator("#scatter")).not.toContainText("賴清德");
  await page.locator("#search").fill("新竹市");
  await expect(page.locator("#search-results button span").first()).toHaveText("新竹市");
});
