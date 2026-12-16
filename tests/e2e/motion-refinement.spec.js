import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
const ready = (page) => expect(page.locator("#chart-question")).toBeVisible();

test("HHI has no percent sign in the mark, legend, tooltip or fixed reading", async ({
  page,
}) => {
  await page.goto(
    "/explore/?chart=hex&l=county&m=concentration&hex-labels=detail",
  );
  await ready(page);
  const mark = page.locator('#scatter .unit[data-region-key="10004/000"]');
  await expect(mark).toHaveAttribute("aria-label", /HHI 0\.34/);
  expect(await mark.getAttribute("aria-label")).not.toContain("%");
  await expect(mark.locator(".unit-value")).toHaveText("0.34");
  expect(await page.locator("#legend").textContent()).not.toContain("%");
  await mark.hover();
  await expect(page.locator("#map-tooltip .tip-current")).toHaveText(
    /HHI 0\.34$/,
  );
  await mark.click();
  await expect(page.locator("#linked-reading")).toContainText("HHI 0.34");
  expect(await page.locator("#linked-reading").textContent()).not.toContain(
    "%",
  );
});

for (const width of [1280, 1440, 1920])
  for (const split of [50, 60])
    test(`dual hex fits labels and offshore insets ${width} ${split}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(
        `/explore/?chart=hex&dual=1&split=${split}&l=county&detail=0`,
      );
      await ready(page);
      await expect(
        page.locator("#scatter .alternative-stage .unit"),
      ).toHaveCount(22);
      const result = await page.evaluate(() => {
        const labels = [...document.querySelectorAll("#scatter .unit-name")]
          .filter((n) => +getComputedStyle(n).opacity > 0)
          .map((n) => ({
            name: n.textContent,
            box: n.getBoundingClientRect(),
            unit: n
              .closest(".unit")
              .querySelector(".unit-shape")
              .getBoundingClientRect(),
          }));
        const overlapping = [];
        for (let i = 0; i < labels.length; i++)
          for (let j = i + 1; j < labels.length; j++) {
            const a = labels[i].box,
              b = labels[j].box;
            if (
              a.left < b.right &&
              a.right > b.left &&
              a.top < b.bottom &&
              a.bottom > b.top
            )
              overlapping.push([labels[i].name, labels[j].name]);
          }
        const insetBottom = Math.max(
          ...[...document.querySelectorAll(".inset-frame")].map(
            (n) => n.getBoundingClientRect().bottom,
          ),
        );
        const zoom = document
            .querySelector(".zoom-readout")
            .getBoundingClientRect(),
          band = document
            .querySelector(".linked-reading-band")
            .getBoundingClientRect();
        const plot = document
          .querySelector("#chart-pane")
          .getBoundingClientRect();
        const legend = document
          .querySelector("#legend")
          .getBoundingClientRect();
        const marks = [
          ...document.querySelectorAll("#scatter .unit-shape"),
        ].map((n) => n.getBoundingClientRect());
        return {
          overlapping,
          names: labels.map((n) => n.name),
          outside: labels
            .filter(
              (n) =>
                n.box.left < n.unit.left ||
                n.box.right > n.unit.right ||
                n.box.top < n.unit.top ||
                n.box.bottom > n.unit.bottom,
            )
            .map((n) => n.name),
          insetBottom,
          zoomTop: zoom.top,
          plotBottom: plot.bottom,
          bandTop: band.top,
          legendTop: legend.top,
          marksBottom: Math.max(...marks.map((n) => n.bottom)),
          overflow: document.documentElement.scrollWidth > innerWidth,
          scroll: document.documentElement.scrollHeight > innerHeight,
        };
      });
      expect(result.overlapping).toEqual([]);
      expect(result.outside).toEqual([]);
      expect(result.names.length).toBe(22);
      expect(result.insetBottom).toBeLessThan(result.zoomTop - 8);
      expect(result.marksBottom).toBeLessThan(result.legendTop);
      expect(result.plotBottom).toBeLessThanOrEqual(result.bandTop);
      expect(result.overflow).toBe(false);
      expect(result.scroll).toBe(false);
    });

for (const width of [1280, 1440, 1920])
  test(`transfer endpoint matches real SVG size at ${width} with a scaled canvas`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/explore/?l=county");
    await ready(page);
    await page.evaluate(() => {
      document.querySelector("#scatter").style.width = "84%";
      document.querySelector("#scatter").style.height = "84%";
    });
    for (const chart of ["hex", "bubble"]) {
      await page.locator(`button[data-chart="${chart}"]`).click();
      await expect(page.locator(".region-transfer")).toHaveCount(1);
      const errors = await page.evaluate(async () => {
        const overlay = document.querySelector(".region-transfer");
        for (const a of overlay.getAnimations({ subtree: true })) {
          a.pause();
          a.currentTime = 624;
        }
        await new Promise(requestAnimationFrame);
        return ["65000/000", "09007/000", "10004/000"].map((key) => {
          const a = overlay
            .querySelector(`[data-motion-region="${key}"] .transfer-mark`)
            .getBoundingClientRect();
          const b = document
            .querySelector(
              `#scatter .unit[data-region-key="${key}"] .unit-shape`,
            )
            .getBoundingClientRect();
          return Math.max(
            Math.abs(a.x - b.x),
            Math.abs(a.y - b.y),
            Math.abs(a.width - b.width),
            Math.abs(a.height - b.height),
          );
        });
      });
      expect(Math.max(...errors)).toBeLessThan(1);
      await page.locator('button[data-chart="map"]').click();
      await page.waitForTimeout(850);
    }
  });

test("scroll settles the transfer and the fixed county survives chart changes", async ({
  page,
}) => {
  await page.goto("/explore/?l=county&r=10004/000&detail=0");
  await ready(page);
  await page.locator('button[data-chart="hex"]').click();
  await expect(page.locator(".region-transfer")).toHaveCount(1);
  expect(
    await page.locator(".region-transfer .transfer-label").count(),
  ).toBeLessThanOrEqual(7);
  await expect(page.locator(".transfer-fixed-label")).toHaveText("新竹縣");
  // The desktop plot is viewport-bound in V6. Exercise the same scroll
  // cancellation signal without relying on an obsolete lower chapter.
  await page.evaluate(() => window.dispatchEvent(new Event("scroll")));
  await page.waitForTimeout(200);
  await expect(page.locator(".region-transfer,.motion-receiving")).toHaveCount(
    0,
  );
  await expect(page.locator("#linked-reading .linked-place")).toHaveText(
    "新竹縣",
  );
  await page.locator('button[data-chart="bubble"]').click();
  await page.waitForTimeout(900);
  await expect(page.locator("#linked-reading")).toContainText("固定查看");
  await expect(
    page.locator('#scatter .unit[data-region-key="10004/000"]'),
  ).toHaveClass(/pinned-selection/);
});

test("interrupted bubble layout always restores labels and a fixed readout", async ({
  page,
}) => {
  await page.goto(
    "/explore/?chart=bubble&l=county&r=65000/000&detail=0&bubble-layout=pack",
  );
  await ready(page);
  for (const mode of ["geo", "rank", "pack", "bar", "geo"])
    await page.locator("#bubble-layout").selectOption(mode);
  await page.waitForTimeout(800);
  await expect(page.locator(".unit.moving")).toHaveCount(0);
  await expect(page.locator("#linked-reading .linked-place")).toHaveText(
    "新北市",
  );
  await page.locator('button[data-chart="hex"]').click();
  await page.waitForTimeout(900);
  await expect(page.locator(".unit.moving")).toHaveCount(0);
});

test("dual ternary readings are complete, ordered and outside the plotting panes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(
    "/explore/?chart=ternary&dual=1&split=60&l=town&r=10007/050&detail=0",
  );
  await ready(page);
  const host = page.locator("#linked-reading");
  await expect(host.locator(".linked-side")).toHaveCount(2);
  const values = host.locator(".linked-side").nth(1).locator(".linked-part");
  await expect(values).toHaveCount(3);
  expect(await values.allTextContents()).toEqual([
    "賴清德 34.02%",
    "侯友宜 32.67%",
    "柯文哲 33.31%",
  ]);
  const bounds = await host.evaluate((n) => ({
    scroll: n.scrollWidth,
    width: n.clientWidth,
    rect: n.getBoundingClientRect().toJSON(),
  }));
  expect(bounds.scroll).toBe(bounds.width);
  const pane = await page.locator("#chart-pane").boundingBox();
  expect(bounds.rect.top).toBeGreaterThanOrEqual(pane.y + pane.height);
  await page.locator('[data-ternary-view="full"]').click();
  await expect(values).toHaveCount(3);
  await expect(page.locator("#ternary-view-count")).toContainText("368");
});

test("single-screen cover hands off to the same district and a comparable history pair", async ({page}) => {
  await page.goto("/");
  await expect(page.locator(".home-discover-grid")).not.toBeVisible();
  const place=page.locator('.cover-map [data-place="10018"]');
  await place.hover();
  const before=await place.boundingBox();
  await page.mouse.move(10,10);
  await expect.poll(()=>place.boundingBox()).toEqual(before);
  await place.click();
  await expect(page.locator("#scope-summary")).toContainText("新竹市");
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await page.locator("#atlas-plate nav button").filter({hasText:"歷屆變化"}).click();
  await expect(page.locator("#county-history-dialog")).toBeVisible();
  await expect(page.locator("#county-history-county")).toHaveValue("10018");
  await page.locator("#county-history-metric").selectOption("dpp");
  await expect(page.locator(".county-history-pair")).toContainText(
    /55\.26%.*34\.79%.*-20\.46/,
  );
  const other = page.locator('.history-county-shape[data-year="2024"][data-county="10013"]');
  const pair = page.locator(".county-history-pair");
  // A redraw beneath a stationary pointer can fire enter without movement.
  await other.dispatchEvent("pointerenter");
  await expect(pair).toContainText("新竹市");
  await other.hover();
  await expect(pair).toContainText("屏東縣");
  await expect(page.locator(".history-county-shape.hovered")).toHaveCount(3);
  await page.mouse.move(10,10);
  await expect(pair).toContainText("新竹市");
});

test("125 percent equivalent browser metrics keep the transfer aligned", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1152, height: 720 },
    deviceScaleFactor: 1.25,
  });
  try {
    const page = await context.newPage();
    await page.goto("/explore/?l=county");
    await ready(page);
    await page.locator('[data-chart="hex"]').click();
    await expect(page.locator(".region-transfer")).toHaveCount(1);
    const difference = await page.evaluate(async () => {
      const overlay = document.querySelector(".region-transfer");
      for (const animation of overlay.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 624;
      }
      await new Promise(requestAnimationFrame);
      const a = overlay
        .querySelector('[data-motion-region="65000/000"] .transfer-mark')
        .getBoundingClientRect();
      const b = document
        .querySelector(
          '#scatter .unit[data-region-key="65000/000"] .unit-shape',
        )
        .getBoundingClientRect();
      return Math.max(
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
        Math.abs(a.width - b.width),
        Math.abs(a.height - b.height),
      );
    });
    expect(difference).toBeLessThan(1);
  } finally {
    await context.close();
  }
});

test("rank changes preserve region identity, the fixed reading and unique rows", async ({
  page,
}) => {
  await page.goto("/explore/?l=county&r=10004/000&detail=0");
  await ready(page);
  await page.locator("#list-toggle").click();
  await expect(page.locator(".region-row")).toHaveCount(22);
  await page.evaluate(() => {
    window.rankProbe = document.querySelector(
      '.region-row[data-region="10004/000"]',
    );
  });
  await page.locator("#sort").selectOption("votes");
  await page.locator("#sort").selectOption("turnout");
  await page.waitForTimeout(950);
  expect(
    await page.evaluate(
      () =>
        window.rankProbe ===
        document.querySelector('.region-row[data-region="10004/000"]'),
    ),
  ).toBe(true);
  const keys = await page
    .locator(".region-row")
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.region));
  expect(new Set(keys).size).toBe(22);
  await expect(page.locator("#linked-reading .linked-place")).toHaveText(
    "新竹縣",
  );
  await expect(page.locator(".rank-value-previous,.rank-exit")).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await page.locator(".workspace-more > summary").click();
    await page.locator("#focus-mode").click();
  }
  await expect(page.locator("body")).not.toHaveClass(/focus-mode/);
  await expect(page.locator("#linked-reading .linked-place")).toHaveText(
    "新竹縣",
  );
});

test("ternary minimap follows the live camera and density weight keeps its meaning", async ({
  page,
}) => {
  await page.goto(
    "/explore/?chart=ternary&l=town&r=10007/050&detail=0&density-mode=contour",
  );
  await ready(page);
  await page.locator('[data-ternary-view="full"]').click();
  await page.waitForTimeout(120);
  const result = await page.evaluate(() => {
    const g = document.querySelector(".ternary-content"),
      m = g.transform.baseVal.consolidate().matrix;
    const triangle = g.querySelector(":scope > path").getBBox(),
      clip = document.querySelector("#ternary-plot-clip rect");
    const mini = document.querySelector(".ternary-overview rect"),
      x = +clip.getAttribute("x"),
      y = +clip.getAttribute("y"),
      w = +clip.getAttribute("width"),
      h = +clip.getAttribute("height");
    const clamp = (v, max) => Math.max(0, Math.min(max, v));
    const mx = (v) =>
        clamp((((v - m.e) / m.a - triangle.x) / triangle.width) * 70, 70),
      my = (v) =>
        clamp((((v - m.f) / m.d - triangle.y) / triangle.height) * 61, 61);
    const expected = [mx(x), my(y), mx(x + w) - mx(x), my(y + h) - my(y)];
    const actual = ["x", "y", "width", "height"].map(
      (k) => +mini.getAttribute(k),
    );
    const dot = document.querySelector(".ternary-dot:not(.mark-selected)"),
      matrix = dot.getScreenCTM();
    return {
      error: Math.max(...actual.map((v, i) => Math.abs(v - expected[i]))),
      radius: +dot.getAttribute("r") * Math.hypot(matrix.a, matrix.b),
    };
  });
  expect(result.error).toBeLessThan(0.1);
  expect(result.radius).toBeCloseTo(4.5, 1);
  await page.waitForTimeout(650);
  await page.locator(".workspace-more > summary").click();
  await page.locator("#workspace-options").click();
  await page.locator("#ternary-settings-open").click();
  await page.locator("#ternary-density-weight").selectOption("votes");
  await page.locator('#ternary-settings-form button[type="submit"]').click();
  await expect(page.locator('.density-key[data-weight="votes"]')).toContainText(
    "票源規模密度",
  );
  await expect(page.locator("#linked-reading")).toContainText("賴清德 34.02%");
});

test("closing a dual pane while bubbles load preserves the restored chart", async ({
  page,
}) => {
  await page.route("**/assets/bubbles-*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto("/explore/?l=county&camera=1.5,0,0");
  await ready(page);
  await page.locator("#dual-view").click();
  await page.locator("#pane-chart-type").selectOption("bubble");
  await page.locator("#dual-view").click();
  await page.waitForTimeout(850);
  await expect(page.locator("#view-title")).toHaveText("地理分布");
  await expect(page.locator("body")).not.toHaveClass(/dual-view/);
  await expect(page.locator("#zoom-value")).toHaveText("1.5×");
});
