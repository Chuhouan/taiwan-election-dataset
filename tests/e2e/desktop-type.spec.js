import { test, expect } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

// A CSS stack alone cannot detect a missing ideograph or a weight mismatch.
async function actualFaces(page) {
  await page.evaluate(() => document.fonts.ready);
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  return async (selector) => {
    const { nodeId } = await session.send("DOM.querySelector", {
      nodeId: root.nodeId, selector,
    });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    return [...new Set(fonts.map((f) => f.familyName))];
  };
}

for (const [width, height] of [[1280, 720], [1440, 900]]) {
  test("desktop headings, candidate rates and controls " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/explore/?l=county&r=63000%2F000");
    const plate = page.locator("#atlas-plate");
    await expect(plate.locator("ol li")).toHaveCount(3);
    for (const lang of ["zh-Hant", "zh-Hans"]) {
      if (await page.locator("html").getAttribute("lang") !== lang)
        await page.locator("#language-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const fonts = await actualFaces(page);
      const kai = lang === "zh-Hant" ? "Atlas Kai" : "Atlas Simplified Kai";
      const sans = lang === "zh-Hant" ? "Atlas Taipei" : "Atlas Simplified";
      expect(await fonts("#chart-question")).toEqual([kai]);
      expect(await fonts(".brand b")).toEqual([kai]);
      expect(await fonts("#plate-numbers header strong")).toEqual([sans]);
      expect(await fonts(".plate-lead b")).toContain("Atlas Figures");
      const layout = await plate.evaluate((el) => {
        const right = [...el.querySelectorAll("li b")].map((n) => n.getBoundingClientRect().right);
        const box = el.getBoundingClientRect();
        const toolbar = document.querySelector(".map-toolbar").getBoundingClientRect();
        return {
          aligned: Math.max(...right) - Math.min(...right) < 1,
          visible: box.top > toolbar.bottom && box.bottom < innerHeight,
          fits: el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
        };
      });
      expect(layout).toEqual({ aligned: true, visible: true, fits: true });
    }
  });
}

test("history percent unit is secondary and shares do not collide with years", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024&history-metric=dpp");
  await expect(page.locator(".history-map-unit")).toHaveCount(2);
  const fonts = await actualFaces(page);
  expect(await fonts(".history-edition")).toEqual(["Atlas Figures"]);
  expect(await fonts(".history-map-value")).toEqual(["Atlas Figures"]);
  const fits = await page.locator(".history-panel-title").evaluateAll((heads) =>
    heads.every((head) => {
      const year = head.querySelector(".history-edition");
      const value = head.querySelector(".history-map-value");
      const unit = head.querySelector(".history-map-unit");
      return year.getBoundingClientRect().right + 10 < value.getBoundingClientRect().left &&
        (!unit || parseFloat(getComputedStyle(unit).fontSize) < parseFloat(getComputedStyle(value).fontSize));
    }));
  expect(fits).toBe(true);
});
