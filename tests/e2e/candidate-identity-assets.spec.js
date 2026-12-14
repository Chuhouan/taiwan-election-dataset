import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });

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

test("missing and failed portraits show the neutral fallback", async ({ page }) => {
  await page.route("**/candidate-art/*.webp", (route) => route.abort());
  await page.goto("/explore/?e=mayor_2022&r=10015%2F000&inspect=1");
  const candidates = page.locator("#detail-result .result-candidate");
  await expect(candidates).toHaveCount(3);
  const portraits = candidates.locator(".candidate-portrait");
  await expect(portraits).toHaveCount(3);
  await expect.poll(() => portraits.evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0 && image.src.endsWith('/candidate-art/default.svg')))).toBe(true);
});
