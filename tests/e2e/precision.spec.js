import { test, expect } from "@playwright/test";

test.use({ channel:"chrome", reducedMotion:"reduce", viewport:{width:1280,height:720} });

test("year headings have air and every index entry remains reachable", async ({page})=>{
  await page.goto("/");
  await expect(page.locator("#cover-index [data-index-id]")).toHaveCount(292);
  await page.locator("#cover-index a[data-id=president_2000]").click();
  await expect(page.locator(".cover-results li")).toHaveCount(5);
  const labels=page.locator("#cover-index thead th span");
  expect(await labels.evaluateAll(all => all.length>7 && all.every((el,i)=>
    parseFloat(getComputedStyle(el).fontSize)>=12 &&
    (!i || el.getBoundingClientRect().left - all[i-1].getBoundingClientRect().right >= 2)
  ))).toBeTruthy();
  await page.locator("#cover-index .index-modes button").last().click();
  await page.locator("#cover-index [data-index-id]").last().scrollIntoViewIfNeeded();
  expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight)).toBe(true);
});

test("the map starts high and an initial relative grid uses the full stage", async ({page})=>{
  await page.goto("/explore/?l=town");
  await expect(page.locator("#map .geo").first()).toBeVisible();
  expect((await page.locator("#map").boundingBox()).y).toBeLessThanOrEqual(132);
  await page.goto("/explore/?chart=hex&l=town");
  const marks=page.locator("#scatter .unit");
  await expect(marks).toHaveCount(368);
  await expect.poll(()=>marks.evaluateAll(nodes=>{
    const rects=nodes.map(n=>n.getBoundingClientRect());
    return Math.max(...rects.map(r=>r.bottom))-Math.min(...rects.map(r=>r.top));
  })).toBeGreaterThanOrEqual(400);
  expect(await page.locator(".tile-counts text[text-anchor=end]").evaluateAll(nodes=>
    nodes.reduce((sum,n)=>sum+Number(n.textContent),0))).toBe(368);
});

test("switching repeatedly retains comparable town readouts without stale shapes", async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/explore/?chart=small&l=town");
  const marks=page.locator(".small-geo");
  await expect(marks).toHaveCount(1104);
  const tabs=page.locator(".atlas-tabs");
  for (const target of ["map","small","ternary","small","map","small"])
    await tabs.locator('[data-chart="'+target+'"]').click();
  await expect(marks).toHaveCount(1104);
  await expect(page.locator(".small-panel")).toHaveCount(3);
  await page.waitForTimeout(550);
  await expect(page.locator("#scatter")).not.toHaveAttribute("aria-busy","true");
  const district=page.locator('.small-geo[data-region-key="65000/010"]').first();
  await district.hover();
  await expect(page.locator(".small-hover")).toHaveCount(3);
  await expect(page.locator('.small-readout[data-reading=region]')).toHaveCount(3);
  await district.click();
  await page.mouse.move(1,1);
  await expect(page.locator(".small-hover")).toHaveCount(3);
});

test("histogram selection keeps the parent and gates only the foreground", async ({page})=>{
  await page.goto("/explore/?chart=scatter&distribution=histogram&l=town");
  const bins=page.locator(".histogram-bin");
  await page.locator('.histogram-bin[data-count="78"]').click();
  await expect(page.locator(".histogram-active rect")).toHaveCount(1);
  await expect(page.locator(".histogram-universe rect").first()).toBeVisible();
  expect(await bins.evaluateAll(items=>["count","selected"].map(k=>
    items.reduce((n,b)=>n+Number(b.dataset[k]),0)))).toEqual([368,78]);
  await page.locator("#undo-range").click();
  await expect(page.locator(".histogram-universe")).toHaveCount(0);
});

test("history pair keeps the unrounded computation and opens the catalogue",async ({page})=>{
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024");
  const values=page.locator(".county-history-pair");
  await expect(values).toContainText(/新竹市.*55.26%.*34.79%.*20.46/);
  expect((await values.boundingBox()).width).toBeGreaterThan(300);
  await page.locator("#county-history-readout details summary").click();
  await expect(page.locator(".pair-fractions")).toContainText("144,274");
  await page.reload();
  await expect(values).toContainText(/新竹市.*55.26%.*34.79%.*20.46/);
  await page.locator(".history-register:visible").click();
  await expect(page.locator(".election-picker[open]")).toBeVisible();
  await page.locator(".picker-close").click();
  await expect(values).toBeVisible();
});

test("party ballots and initiative votes each use distinct denominators", async ({page})=>{
  await page.goto("/explore/?e=partylist_2024");
  const table=page.locator(".list-comparison");
  await expect(table).toContainText("13,776,736");
  await expect(table).toContainText("38.24%");
  await expect(table.locator("div")).toHaveCount(3);
  await page.goto("/explore/?referendum=1");
  await expect(page.locator(".rf-ballots")).toContainText("47.16%");
  await expect(page.locator(".rf-threshold")).toContainText("19.19%");
  await expect(page.locator(".rf-threshold")).toContainText("25%");
});

test("three dual proportions retain the same 24 selected districts",async ({page})=>{
  await page.goto("/explore/?mode=filter&l=town&f-candidate=柯文哲&f-share=30&f-turnout=70&f-margin=5&dual=1&chart=ternary");
  const scope=page.locator("#scope-summary");
  await expect(scope).toContainText("24／368");
  for(const ratio of ["40","50","60"]){
    await page.selectOption("#dual-split",ratio);
    await expect(scope).toContainText("24／368");
    await expect(page.locator("#map")).toBeVisible();
    await expect(page.locator("#scatter")).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>{
      const rect=id=>document.querySelector(id).getBoundingClientRect();
      return rect("#map").right <= rect("#scatter").left + 2;
    })).toBe(true);
  }
  await page.reload();
  await expect(scope).toContainText("24／368");
  await expect(page.locator("#dual-split")).toHaveValue("60");
});
test("overlapping votes are listed outside the map without moving the islands", async ({ page }) => {
  await page.goto("/explore/?l=town&map-encoding=symbols");
  const symbol = page.locator('.vote-symbol[data-region-key="63000/030"]');
  await expect(symbol).toBeVisible();
  const plot = page.locator("#map");
  const before = await plot.boundingBox();
  const { x, y, width, height } = await symbol.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  const list = page.locator("#symbol-neighbours");
  await expect(list).toBeVisible();
  await expect(list.locator("span")).toHaveCount(4);
  const box = await list.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(before.y + before.height - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(721);
  await page.mouse.move(0, 0);
  await expect(list).toBeHidden();
  expect(await plot.boundingBox()).toEqual(before);
});

test("ternary zoom stays outside vertex names, then moves to the dual pane", async ({page})=>{
  await page.goto("/explore/?chart=ternary&r=63000%2F060&detail=1&inspect=1");
  const scale = () => page.locator("#scatter").evaluate(node => node.__zoom?.k);
  const controls = page.locator("#ternary-view #ternary-navigation");
  await expect(controls).toBeVisible();
  await expect.poll(scale).toBe(1);
  for(const [width,height] of [[1100,768],[1280,720],[1440,900]]){
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>{
      const nav = document.querySelector("#ternary-navigation").getBoundingClientRect();
      const plot = document.querySelector("#scatter").getBoundingClientRect();
      return nav.bottom <= plot.top + 1 && nav.right <= plot.right;
    })).toBe(true);
  }
  await controls.locator('[data-ternary-nav="in"]').click();
  await expect.poll(scale).toBeGreaterThan(1);
  await controls.locator('[data-ternary-nav="reset"]').click();
  await expect.poll(scale).toBe(1);
  await page.locator("#dual-view").click();
  await expect(page.locator("#right-pane-tools #ternary-navigation")).toBeVisible();
  await page.locator("#dual-view").click();
  await expect(controls).toBeVisible();
  await expect(page.locator("#inspection-status-slot .scope-pin")).toBeVisible();
});
