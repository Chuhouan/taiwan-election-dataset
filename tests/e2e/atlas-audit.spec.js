import { test, expect } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("the cover retains the year hit targets and expands a five-way ballot", async ({page}) => {
  await page.setViewportSize({width:1280,height:640});
  await page.goto("/");
  for (const suffix of ["_2000","_2008","","_2004","_2000"]) {
    const link = page.locator("#cover-index a[data-id=president"+suffix+"]");
    await expect(link).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await link.boundingBox();
    await link.click();
    await expect(page.locator(".cover-results li")).toHaveCount(suffix === "_2000" ? 5 : suffix ? 2 : 3);
    const after = await link.boundingBox();
    expect(Math.abs(before.y-after.y)).toBeLessThanOrEqual(1);
    expect(after.height).toBeGreaterThanOrEqual(24);
  }
  await page.locator(".cover-enter").click();
  await page.locator(".plate-all").click();
  await expect(page.locator(".atlas-returns tbody tr")).toHaveCount(5);
  await page.keyboard.press("Escape");
  await expect(page.locator(".atlas-returns")).not.toBeVisible();
});

test("arrow search keeps the current range and leaving any inset restores the pinned place", async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/explore/?l=county");
  await expect(page.locator("#plate-numbers header")).toBeVisible();
  const input=page.locator("#search");
  await input.fill("新竹");
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await expect(page.locator("#search-results .search-active")).toContainText("新竹市");
  await input.press("Enter");
  const reading=page.locator("#plate-numbers header");
  await expect(reading).toContainText("新竹市");
  expect(new URL(page.url()).searchParams.has("c")).toBe(false);
  await expect(page.locator(".inset-scope")).toHaveCount(3);
  for (const inset of await page.locator(".inset-scope").all()) {
    const title=inset.locator(".inset-title").first();
    const box=await title.boundingBox();
    await page.mouse.move(box.x+10,box.y+5);
    await expect(reading).toContainText(await title.textContent());
    await page.mouse.move(311,358);
    await expect(reading).toContainText("新竹市");
  }
  await expect(page.locator(".label-leaders line,.city-anchor")).toHaveCount(0);
});

test("empty conditions distinguish inactive drafts from resetting applied highlights", async ({page}) => {
  await page.goto("/explore/?l=county");
  await page.locator("#conditions-open").click();
  const apply=page.locator("#filter-apply");
  await expect(apply).toBeDisabled();
  await page.locator("#filter-share").fill("35");
  await page.locator("#filter-highlight").click();
  await page.locator("#filter-share").fill("");
  await expect(apply).toHaveText("清除已套用條件");
  await apply.click();
  await expect(apply).toBeDisabled();
  await expect(page.locator("#map .condition-muted")).toHaveCount(0);
});

test("direct dual links reserve the count and outside list before positioning the axis", async ({page}) => {
  await page.setViewportSize({width:1280,height:720});
  await page.goto("/explore/?dual=1&l=town&chart=ternary&ternary-focus=1&split=60");
  await expect(page.locator("#ternary-outside")).toBeVisible();
  await expect(page.locator(".ternary-axis-key text")).toHaveCount(3);
  await expect.poll(()=>page.evaluate(()=>{
    const box = selector=>document.querySelector(selector).getBoundingClientRect();
    const key = box(".ternary-axis-key");
    return key.top > box("#right-pane-head").bottom && box("#legend").top-key.bottom >= 280;
  })).toBe(true);
  await page.selectOption("#ternary-outside",{index:1});
  await expect(page.locator("#ternary-view-count")).toContainText("全部 368");
});
