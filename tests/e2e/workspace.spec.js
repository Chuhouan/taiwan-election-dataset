import { test, expect } from "@playwright/test";
test.use({ channel: "chrome", reducedMotion: "reduce" });

async function enterAtlas(page) {
  await page.goto("/");
  await page.locator(".cover-enter").click();
  await expect(page.locator(".map-workspace")).toHaveAttribute(
    "data-layout-ready",
    "true",
  );
  await expect(page.locator("#map .county-geometries path.geo:visible")).toHaveCount(22);
}

test("primary views, shared selection and independent dual zoom", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await enterAtlas(page);
  await page.locator('#map .county-geometries .geo[data-key="10007/000"]').click();
  await expect(page.locator("#plate-numbers")).toContainText("彰化縣");
  for (const chart of ["map", "hex", "bubble", "ternary", "small", "scatter"]) {
    await page.locator(`button[data-chart="${chart}"]`).click();
    await expect(page.locator("body")).toHaveAttribute("data-chart", chart);
    await expect.poll(() => new URL(page.url()).searchParams.get("r")).toBe("10007/000");
  }
  await page.locator('button[data-chart="ternary"]').click();
  await page.locator("#dual-view").click();
  await expect(page.locator("body")).toHaveClass(/dual-view/);
  await expect(page.locator(".ternary-dot")).toHaveCount(22);
  const points = () =>
    page
      .locator(".ternary-dot")
      .evaluateAll((nodes) =>
        nodes.map((n) => [n.getAttribute("cx"), n.getAttribute("cy")]),
      );
  const before = await points();
  const world = page.locator("#map .map-world");
  const transform = await world.getAttribute("transform");
  await page.locator("#zoom-in").click();
  await expect(world).not.toHaveAttribute("transform", transform);
  expect(await points()).toEqual(before);
  await page.locator("#dual-map-focus").click();
  await expect(page.locator("body")).toHaveClass(/dual-map-focus/);
  await page.locator("#dual-map-focus").click();
  await page.locator("#dual-chart-focus").click();
  await expect(page.locator("body")).toHaveClass(/dual-chart-focus/);
  expect(errors).toEqual([]);
});
test("deep link restores full reproducible route", async ({ page }) => {
  await page.goto(
    "/#e=president&m=share&l=town&chart=ternary&c=63000&r=63000%2F010&candidate=柯文哲&ternary-focus=1",
  );
  await expect(page.locator("#detail-title")).toHaveText("松山區");
  const hash = new URL(page.url()).hash;
  await page.reload();
  await expect(page.locator("#detail-title")).toHaveText("松山區");
  expect(new URL(page.url()).hash).toBe(hash);
});
test("publication downloads current analysis as SVG", async ({ page }) => {
  // Export remains part of the hash-addressed research workspace.
  await page.goto("/#e=president&l=county&chart=map");
  await expect(page.locator("body")).toHaveAttribute("aria-busy", "false");
  const download = page.waitForEvent("download");
  await page.locator("#image-export").selectOption("svg");
  expect((await download).suggestedFilename()).toMatch(/\.svg$/);
});
for (const [width, height] of [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
])
  test(`desktop map ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await enterAtlas(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("#legend")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#atlas-plate")).toBeInViewport({ ratio: 1 });
    const islands = page.locator("#map .inset-scope");
    await expect(islands).toHaveCount(3);
    for (const inset of await islands.all()) {
      await expect(inset).toBeInViewport({ ratio: 1 });
    }
    const regions = await page.locator("#map .county-geometries path.geo").evaluateAll(
      (paths) => paths.map((p) => p.getBoundingClientRect().toJSON()),
    );
    const rightColumn = await page.locator("#atlas-plate").boundingBox();
    for (const region of regions) {
      expect(region.left).toBeGreaterThanOrEqual(0);
      expect(region.top).toBeGreaterThanOrEqual(0);
      expect(region.right).toBeLessThan(rightColumn.x);
      expect(region.bottom).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await testInfo.attach(`map-${width}.png`, {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    });
  });
