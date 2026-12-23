import { test, expect } from "@playwright/test";
test.use({ channel: "chrome", reducedMotion: "reduce" });
const cn = process.env.ATLAS_PREVIEW_PORT === "4174";
const hub = "/explore/?e=legislator&chamber=1&results=1";
async function select(page, selector, key) {
  await page.selectOption(selector, key);
  await page.waitForSelector("#poll-page:not([aria-busy]) .hem-total");
}
test("navigation, list members, party sums, seat shares and permanent links", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".atlas-nav [data-workspace=seats]").click();
  const dots = page.locator(".hem-dots circle"),
    read = page.locator(".hem-read");
  await expect(dots).toHaveCount(113);
  await page.locator(".hem-legend button[data-party='0']").click();
  await page.locator(".hem-legend button[data-party='1']").click();
  await expect(read).toContainText("103 / 113");
  await expect(page.locator(".hem-dots circle:not(.dim)")).toHaveCount(103);
  await page.reload();
  await expect(page.locator(".hem-dots circle:not(.dim)")).toHaveCount(103);
  await page.locator("#hem-search").fill(cn ? "韩国瑜" : "韓國瑜");
  const only = page.locator(".hem-dots circle:not(.dim)");
  await expect(only).toHaveCount(1);
  await only.click();
  await page.mouse.move(1, 1);
  await expect(read).toContainText(cn ? "韩国瑜" : "韓國瑜");
  await page.selectOption("#hem-order", "kind");
  await page.reload();
  await expect(read).toContainText(cn ? "韩国瑜" : "韓國瑜");
  await expect(page.locator(".hem-dots [aria-pressed=true]")).toHaveCount(1);
  await read.locator("a").click();
  await expect(page.locator(".chamber-link")).toHaveCount(0);
  await expect(page.locator(".poll-seat-arc circle")).toHaveCount(34);
});
test("all available assemblies and councils render, including every historical county", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(hub);
  await page.waitForSelector(".hem-total");
  const values = (s) =>
    page.locator(s + " option").evaluateAll((els) => els.map((el) => el.value));
  let charts = 0,
    seats = 0;
  for (const f of await values("#hem-family")) {
    await select(page, "#hem-family", f);
    for (const d of await values("#hem-term")) {
      await select(page, "#hem-term", d);
      const areas = await values("#hem-area");
      for (const a of areas.length ? areas : [""]) {
        if (a) await select(page, "#hem-area", a);
        const x = await page.evaluate(() => {
          const $ = (s) => document.querySelector(s);
          const dots = [...document.querySelectorAll(".hem-dots circle")];
          const n = Number($(".hem-total").textContent);
          const sum = (s) =>
            [...document.querySelectorAll(s)].reduce(
              (v, b) => v + Number(b.textContent),
              0,
            );
          const single = $(".hem-types button") == null;
          const valid =
            dots.length === n &&
            n === sum("button.hem-row b") &&
            (single || n === sum(".hem-types b")) &&
            dots.every((c) => {
              const r = c.getBoundingClientRect();
              return (
                document.elementFromPoint(
                  r.x + r.width / 2,
                  r.y + r.height / 2,
                ) === c
              );
            });
          return {
            valid,
            n,
            date: new URL(location.href).searchParams.get("council") || "",
            width: document.documentElement.scrollWidth,
          };
        });
        if (!x.valid || x.date !== a || x.width > 1280)
          throw Error(JSON.stringify({ f, d, a, x }));
        charts++;
        seats += x.n;
      }
    }
  }
  expect(errors).toEqual([]);
  expect([charts, seats]).toEqual([255, 11757]);
});
test("district returns open the same council, special elections point back to the regular election", async ({
  page,
  request,
}) => {
  const all = await (await request.get("/election-index.json")).json();
  const go = (e) => page.goto("/explore/?e=catalog-" + e.id + "&results=1");
  await go(
    all.find((e) => e.date === "2022-11-26" && e.name === "直轄市議員（區域）"),
  );
  await page.selectOption("#poll-region", "臺中市");
  await expect(page.locator(".chamber-link")).toHaveCount(0);
  const arc = page.locator(".poll-seat-arc");
  await expect(arc).toBeVisible();
  expect(await arc.locator("circle").count()).toBeGreaterThan(0);
  await arc.locator("circle").first().click();
  await expect(page.locator("#poll-detail")).toContainText(cn ? "台中市" : "臺中市");
  await go(
    all.find((e) => e.kind === "補選" && e.name.startsWith("新竹縣議會第20")),
  );
  await expect(page.locator(".poll-mast a[href*='chamber=1']")).toHaveCount(0);
  await expect(page.locator(".poll-related a").first()).toHaveAttribute("href", /results=1/);
  await go(all.find((e) => e.date === "1987-08-15"));
  await expect(page.locator("#poll-page h1")).toBeVisible();
  await expect(page.locator(".poll-mast a[href*='chamber=1']")).toHaveCount(0);
});
