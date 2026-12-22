import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("the stamp identifies the election winner, independent of the local leader", async ({page}) => {
  for (const [query, name] of [
    ["r=10009/080", /[賴赖]清德/],
    ["r=63000/010", /[賴赖]清德/],
    ["e=mayor_2018&r=63000/010", /柯文哲/],
    ["e=president_2020&r=63000/010", /蔡英文/],
    ["e=legislator&chart=map&detail=0&l=county&r=63000:01/000", /[吳吴]思[瑤瑶]/],
  ]) {
    await page.goto("/explore/?" + query + (query.includes("l=county") ? "" : "&l=town"));
    const marked = page.locator("#atlas-plate li > span:has(.elected-mark)");
    await expect(marked).toHaveCount(1);
    await expect(marked).toContainText(name);
  }
  await page.goto("/explore/?e=partylist_2024&l=county&r=63000/000");
  await expect(page.locator("#atlas-plate li").first()).toBeVisible();
  await expect(page.locator("#atlas-plate .elected-mark")).toHaveCount(0);
});

test("scope detail emblems never collide with names and the national totals stay aligned", async ({page}) => {
  await page.setViewportSize({width:1280,height:720});
  await page.goto("/explore/?l=county");
  await expect(page.locator("#atlas-plate .elected-mark")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const names = page.locator("#atlas-plate li > span");
  await expect(page.locator("#atlas-plate .plate-ticket")).toHaveCount(3);
  expect(await names.evaluateAll(rows => rows.every(row => {
    const [badge,ticket] = row.children;
    const [primary,deputy] = ticket.children;
    return badge.getBoundingClientRect().right <= ticket.getBoundingClientRect().left &&
      primary.getBoundingClientRect().bottom <= deputy.getBoundingClientRect().top &&
      ticket.getBoundingClientRect().right <= row.parentElement.querySelector(":scope > b").getBoundingClientRect().left &&
      primary.offsetHeight <= parseFloat(getComputedStyle(primary).lineHeight) + 1;
  }))).toBe(true);
  await page.locator("#national-baseline > summary").click();
  const baseline = page.locator("#national-scores .national-card");
  await expect(baseline.first()).toBeVisible();
  expect(await baseline.evaluateAll(cards => cards.every(card =>
    card.scrollWidth <= card.clientWidth + 1 &&
    card.querySelector(".score-main").getBoundingClientRect().left >=
      card.querySelector(".score-name").getBoundingClientRect().right + 4
  ))).toBe(true);
  await page.goto("/explore/?l=town&r=63000/010&detail=1");
  const people = page.locator(".detail-sidebar .result-candidate .result-name");
  await expect(people).toHaveCount(3);
  await expect(people.first()).toBeVisible();
  const overflow = await people.evaluateAll(rows =>
    rows.some(row => row.scrollWidth > row.clientWidth + 1));
  expect(overflow).toBe(false);
  await expect(page.locator(".detail-sidebar .elected-mark")).toBeVisible();
  await page.locator("#detail-close").click();
  await expect(page.locator("#detail-close")).toBeHidden();
  await expect(page.locator("#inspection-status-slot")).toContainText("正在查看");
});
