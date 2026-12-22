import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("main navigation exposes the complete index and restores the historical selection", async ({ page }) => {
  await page.goto("/");
  await page.locator('.atlas-nav [data-workspace="elections"]').click();
  await expect(page.locator(".ew-count")).toContainText("296");
  await page.locator('[name="type"]').selectOption("省級選舉");
  await page.locator('[name="year"]').selectOption("1989");
  await page.locator('[data-ew-entry="hist-18795-1989-12-02"]').click();
  await expect(page.locator(".ew-map path")).toHaveCount(25);
  await page.locator('[data-ew-county="臺北縣"]').click();
  await expect(page.locator(".ew-detail h3")).toHaveText(/臺北縣|台北县/);
  await page.reload();
  await expect(page.locator(".ew-detail h3")).toHaveText(/臺北縣|台北县/);
  await page.locator('[name="q"]').fill("missing-election-9999");
  await expect(page.locator(".ew-count")).toContainText("0");
  await expect(page.locator(".ew-detail")).toHaveCount(0);
});

test("2020 election maps all 73 district results, and distribution counts each district once", async ({ page }) => {
  await page.goto("/elections/?contest=be404784efb488c1004009663c892e18");
  await expect(page.locator('[data-ew-district]:not([data-ew-district=""])')).toHaveCount(73);
  await expect(page.locator('[data-ew-county="桃園市"][data-ew-district]')).toHaveCount(6);
  await page.locator('[data-ew-view="spread"]').click();
  const sum = await page.locator(".ew-histogram b").evaluateAll(bins =>
    bins.reduce((count, bin) => count + Number(bin.textContent), 0),
  );
  expect(sum).toBe(73);
});

test("historic referendum and indirect results fit a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/elections/?contest=general-1");
  await expect(page.locator(".ew-map path")).toHaveCount(25);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goto("/elections/?contest=indirect-1990-03-22");
  await expect(page.locator(".ew-table tbody")).toContainText("602");
  await expect(page.locator(".ew-table tbody")).toContainText("93.77%");
  await expect(page.locator(".ew-map")).toHaveCount(0);
});
