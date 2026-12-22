import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("all index entries are selectable in the main analysis workspace", async ({ page, request }) => {
  const index = await (await request.get("/election-index.json")).json();
  const archives = await (await request.get("/archive-catalog.json")).json();
  const ballots = await (await request.get("/referendum.json")).json();
  expect(new Set(index.flatMap(entry => entry.local || []))).toEqual(new Set(archives.entries.map(entry => entry.id)));
  expect(index.filter(entry => entry.ballot)).toHaveLength(ballots.length);
  await page.goto("/explore/");
  const options = page.locator("#election option");
  await expect(page.locator("#election option[value=\"catalog-2026-C1\"]").first()).toBeAttached();
  const actual = await options.evaluateAll(items => items.map(item => item.value));
  expect(index.map(item => item.workbench.election || "catalog-" + item.id).filter(id => !actual.includes(id))).toEqual([]);

  await page.locator(".election-lookup").click();
  const picker = page.locator(".election-picker");
  await expect(picker.locator("output")).toContainText(String(index.length));
  await picker.locator('[name="type"]').selectOption("省級選舉");
  await picker.locator('[name="year"]').selectOption("1989");
  await picker.locator('[name="region"]').selectOption("臺北縣");
  await picker.locator('[data-picker-id="catalog-hist-18795-1989-12-02"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-election","catalog-hist-18795-1989-12-02");
  await expect(page.locator(".county-geometries > path.geo")).toHaveCount(25);
  await expect(page.locator(".town-geometries > path.geo")).toHaveCount(21);
  await expect(page.locator(".town-geometries")).toBeVisible();
  await expect(page.locator(".scope-place")).toContainText(/臺北縣|台北县/);
  await expect(page.locator('button[data-chart="hex"]').first()).toBeEnabled();
  await expect(page.locator('button[data-chart="bubble"]').first()).toBeEnabled();
});

test("2020 regional contests use the standard map and statistical graphics", async ({ page }) => {
  const id = "catalog-be404784efb488c1004009663c892e18";
  await page.goto("/explore/?e=" + id);
  await expect(page.locator(".town-geometries > path.geo")).toHaveCount(73);
  await expect(page.locator(".scope-statistics")).toHaveText(/73／73/);

  await page.goto("/explore/?e=" + id + "&chart=scatter&distribution=histogram");
  const bins = page.locator("#scatter .histogram-bin");
  await expect(page.locator('#scatter .histogram-bin:not([data-count="0"])').first()).toBeVisible();
  expect(await bins.evaluateAll(nodes => nodes.reduce((sum, node) => sum + +node.dataset.count, 0))).toBe(73);
  await expect(page.locator("#scatter [data-axis=margin]")).toBeVisible();
  await page.goto("/explore/?e=" + id + "&chart=scatter&distribution=ecdf");
  await expect(page.locator("#scatter .ecdf-dot")).toHaveCount(73);
  await expect(page.locator("#scatter [data-axis=margin]")).toBeVisible();
});

test("old URLs enter the workspace, with truthful results for nongeographic and partial records", async ({ page }) => {
  await page.goto("/elections/?contest=general-1");
  await expect(page).toHaveURL(/\/explore\/\?e=catalog-general-1/);
  await expect(page.locator(".county-geometries > path.geo")).toHaveCount(25);
  await page.goto("/explore/?e=catalog-indirect-1990-03-22");
  await expect(page.locator("#catalog-result-sheet")).toBeVisible();
  await expect(page.locator("#catalog-result-sheet")).toContainText("602");
  await expect(page.locator("#catalog-result-sheet")).toContainText("93.77");
  await expect(page.locator("#map .geo")).toHaveCount(0);

  await page.goto("/explore/?e=catalog-2026-C1");
  await expect(page.locator("body")).toHaveAttribute("data-election","catalog-2026-C1");
  await expect(page.locator(".scope-statistics")).toHaveText(/6／6/);

  await page.goto("/explore/?e=catalog-by-1997-01-19-0");
  await expect(page.locator("#detail-result")).toContainText(/得票明細待核|得票明细待核/);
  await expect(page.locator(".scope-statistics")).toHaveText(/0／0/);
});
