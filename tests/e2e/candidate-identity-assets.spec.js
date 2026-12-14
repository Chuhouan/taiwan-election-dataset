import { test, expect } from "@playwright/test";

test("presidential candidate portraits load in color on the homepage", async ({ page }) => {
  await page.goto("/");
  const portraits = page.locator(".home-choice .candidate-portrait");
  await expect(portraits).toHaveCount(3);
  await expect.poll(() => portraits.evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
  const rendered = await portraits.evaluateAll((images) => images.map((image) => ({
    complete: image.complete,
    width: image.naturalWidth,
    filter: getComputedStyle(image).filter,
  })));
  expect(rendered.every((image) => image.complete && image.width > 0 && !image.filter.includes("grayscale"))).toBe(true);
});
