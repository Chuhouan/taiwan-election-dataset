import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });

test("presidential candidate portraits load in color on the homepage", async ({ page }) => {
  await page.goto("/");
  const portraits = page.locator(".cover-results .candidate-portrait");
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
  const blocked = new Set();
  await page.route("**/candidate-art/*.webp", (route) => {
    blocked.add(route.request().url());
    return route.abort();
  });
  await page.goto("/explore/?e=mayor_2022&r=10015%2F000&inspect=1");
  // The atlas starts with a compact readout. Lazy portraits in the full
  // inspector only request their files after the reader opens it.
  await page.locator("#atlas-plate nav button").filter({ hasText: "完整結果" }).click();
  await expect(page.locator("#detail-title")).toHaveText("花蓮縣");
  const candidates = page.locator("#detail-result .result-candidate");
  await expect(candidates).toHaveCount(3);
  const portraits = candidates.locator(".candidate-portrait");
  await expect(portraits).toHaveCount(3);
  await expect(portraits.last()).toBeVisible();
  await expect.poll(() => portraits.evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0 && image.src.endsWith('/candidate-art/default.svg')))).toBe(true);
  expect(blocked.size).toBeGreaterThan(0);
});

test("legislative district results use matched official portraits and defaults", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/explore/?e=legislator&r=63000%3A01%2F000&inspect=1");
  const candidate = page.locator("#detail-result .result-candidate").filter({ hasText: "侯漢廷" });
  await expect(candidate).toHaveCount(1);
  await expect(candidate.locator(".candidate-portrait")).toHaveAttribute("src", /candidate-art\/leg-/);
  await expect.poll(() => candidate.locator(".candidate-portrait").evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  const nameLines = await candidate.locator('.result-name').evaluate((el) => {
    const node = Array.from(el.childNodes).find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
    const range = document.createRange(); range.selectNodeContents(node); return range.getClientRects().length;
  });
  expect(nameLines).toBe(1);
  await expect(page.locator('#detail-result .candidate-portrait[src$="default.svg"]').first()).toBeVisible();
});
