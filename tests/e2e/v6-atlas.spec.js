import { test, expect } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });
for (const width of [1280, 1440]) {
  test(
    "cover, live previews, linked map and shareable comparison " + width,
    async ({ page, context }) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width, height: width === 1280 ? 720 : 900 });
      await page.goto("/");
      await page.locator(".cover-enter").click();
      await expect(page.locator("#atlas-plate")).toBeVisible();
      for (const chart of ["hex", "bubble", "ternary", "small", "scatter"]) {
        const tab = page.locator(chart === "scatter" ? ".distribution-menu>summary" :
          '.atlas-tabs button[data-chart="' + chart + '"]');
        await tab.hover();
        await expect(page.locator(".atlas-preview svg").first()).toBeVisible();
        await expect(
          page.locator(".atlas-preview svg > *").first(),
        ).toBeAttached();
        await page.mouse.move(2, 2);
        await expect(page.locator(".atlas-preview")).toBeHidden();
      }
      const county = page.locator(
        '#map .county-geometries .geo[data-key="10007/000"]',
      );
      const start = await county.boundingBox();
      await county.click();
      await expect(page.locator("#plate-numbers")).toContainText(/彰化[县縣]/);
      await expect(page.locator("#plate-numbers")).toContainText("固定查看");
      await expect(page.locator("#scope-summary")).toContainText("22／22");
      await expect(page.locator("#map-host")).not.toHaveClass(
        /map-transformed/,
      );
      expect(await county.boundingBox()).toEqual(start);
      await page
        .locator("#atlas-plate button")
        .filter({ hasText: /完整排名/ })
        .click();
      const row = page.locator('[data-ac-row="10007/000"]');
      await expect(row).toHaveAttribute("aria-pressed", "true");
      await expect(row).toBeInViewport();
      await expect(page.locator("#ac-back")).toBeInViewport();
      await page.locator("#ac-field").selectOption("valid");
      await page.locator("#ac-query").fill("彰化");
      await expect(page.locator("#ac-total")).toContainText("1／22");
      await expect(page).toHaveURL(/ac-q=/);
      const second = await context.newPage();
      await second.goto(page.url());
      await expect(second.locator("#ac-field")).toHaveValue("valid");
      await expect(second.locator("#ac-query")).toHaveValue("彰化");
      await expect(second.locator("#ac-total")).toContainText("1／22");
      await second.close();
      await page.locator("#ac-back").click();
      await expect(page.locator("#plate-numbers")).toContainText(/彰化[县縣]/);
      await expect(page.locator("#plate-numbers")).toContainText("固定查看");
      await expect(page.locator("#atlas-comparison")).toBeHidden();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollHeight - innerHeight,
          ),
        )
        .toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    },
  );
}
test("short viewport keeps advanced metrics and offshore insets on the same canvas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const m of ["bivariate", "margin", "difference", "share", "turnout"]) {
    await page.goto("/explore/?l=town&m=" + m);
    await expect(page.locator("#atlas-plate")).toBeVisible();
    await expect(page.locator("#legend")).toBeVisible();
    const legend = await page.locator("#legend").boundingBox();
    const inlet = await page.locator(".inset-title").first().boundingBox();
    expect(legend.y + legend.height, m).toBeLessThan(inlet.y);
    expect(
      (await page.locator("#map-host").boundingBox()).height,
    ).toBeGreaterThan(510);
  }
});

test("geographic bubbles and the local cumulative vote curve use identical denominators", async ({
  page,
}) => {
  await page.goto("/explore/?l=town&chart=bubble&bubble-layout=geo");
  await expect(page.locator(".bubble-coverage")).toBeVisible();
  const groups = page.locator(".bubble-unit");
  await expect(groups).toHaveCount(368);
  const data = await groups.evaluateAll((elements) =>
    elements
      .map((g) => {
        const b = g.querySelector(".unit-shape").getBoundingClientRect();
        return {
          total: Number(g.dataset.votes),
          x: b.x + b.width / 2,
          y: b.y + b.height / 2,
        };
      })
      .sort((a, b) => b.total - a.total),
  );
  const total = data.reduce((s, d) => s + d.total, 0);
  expect(total).toBe(13947506);
  for (const n of [5, 47, 100]) {
    const d = data[n - 1],
      pct = (data.slice(0, n).reduce((s, r) => s + r.total, 0) * 100) / total;
    await page.mouse.move(d.x, d.y);
    await expect(page.locator(".coverage-caption")).toContainText(
      new RegExp("前 " + n + " 地[區区] · 占[範范][圍围] " + pct.toFixed(2).replace(".","\\.") + "%"),
    );
    await expect(page.locator(".bubble-reading header")).toContainText(
      "第 " + n + " / 368",
    );
  }
});

test("the map opens geographic bubbles, with the user's later layout retained", async ({
  page,
}) => {
  await page.goto("/explore/?l=town");
  const tab = (chart) =>
    page.locator('.atlas-tabs button[data-chart="' + chart + '"]');
  await tab("bubble").click();
  await expect(page.locator(".bubble-unit")).toHaveCount(368);
  await expect(page.locator("#bubble-layout")).toHaveValue("geo");
  await expect(page.locator(".bubble-coverage")).toBeVisible();
  await page.locator("#bubble-layout").selectOption("county");
  await expect(page.locator("#bubble-layout")).toHaveValue("county");
  await expect(page.locator(".county-bubble-map")).toBeVisible();
  await page.locator("#bubble-layout").selectOption("pack");
  await page.locator("#bubble-ranking").click();
  await expect(page.locator("#bubble-ranking")).toHaveAttribute("aria-pressed","true");
  await tab("map").click();
  await expect(page.locator("#atlas-plate")).toBeVisible();
  await tab("bubble").click();
  await expect(page.locator("#bubble-layout")).toHaveValue("pack");
});
test("empty condition feedback clears without changing the chosen chart", async ({
  page,
}) => {
  await page.goto("/explore/?chart=ternary&f-share=100");
  await page.locator(".atlas-empty button").last().click();
  await expect(page.locator(".atlas-empty")).toBeHidden();
  await expect(page.locator(".ternary-dot").first()).toBeAttached();
  await expect(page.locator("#scope-summary")).toContainText("368／368");
});
test("historic composition highlights the same party across terms and reselects a year", async ({
  page,
}) => {
  await page.goto(
    "/explore/?mode=history&e=legislator&chart=small&parliament-history=2024&parliament-view=flow",
  );
  const block = page.locator(
    '.parliament-flow-column[data-year="2008"] rect[data-party="國民黨"]',
  );
  await block.hover();
  await expect(
    page.locator(".parliament-flow-block.seat-emphasis"),
  ).toHaveCount(5);
  await block.click();
  await expect(
    page.locator("#parliament-history-detail .history-detail-year"),
  ).toContainText("2008");
  await expect(page).toHaveURL(/parliament-history=2008/);
});
