import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({
  channel: "chrome",
  reducedMotion: "reduce",
  viewport: { width: 1280, height: 720 },
});
const data = async (file) =>
  JSON.parse(await readFile("public/register/" + file, "utf8"));

test("register links every original dataset once, verifies IDs, results and years", async () => {
  const rows = await data("index.json");
  expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
  const archive = JSON.parse(
    await readFile("dist/archive-catalog.json", "utf8"),
  );
  expect(rows.flatMap((x) => x.local || []).sort()).toEqual(
    archive.entries
      .filter((e) => !/^(村里長|鄉鎮市長|鄉鎮市民代表)/.test(e.office))
      .map((e) => e.id)
      .sort(),
  );
  expect(
    rows.filter((r) =>
      /村里長|里長|村長|鄉鎮市長|鄉長|鎮長|鄉鎮市民代表|鄉民代表|鎮民代表/.test(
        r.name,
      ),
    ),
  ).toHaveLength(0);
  const years = new Set(rows.map((r) => (r.date || r.published).slice(0, 4)));
  for (let year = 1987; year <= 2026; year++)
    expect(years.has(String(year))).toBeTruthy();
  expect(await data("gaps.json")).toEqual(
    rows.filter((r) => ["結果摘要", "待補票數"].includes(r.status)),
  );
  expect(rows.filter((x) => x.kind === "罷免" && x.total)).toHaveLength(41);
  expect(
    rows.filter((x) => x.kind === "重行選舉").map((x) => x.name),
  ).toContain("嘉義市長重行選舉");
  expect(rows.filter((x) => x.name === "總統副總統")).toHaveLength(8);
  for (const r of rows) {
    expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    if (!r.source.startsWith("https://")) throw Error(r.id);
    if (r.total) {
      const { yes, no, eligible, invalid } = r.total;
      if (
        yes < 0 ||
        no < 0 ||
        (eligible != null && yes + no + invalid > eligible)
      )
        throw Error(r.id);
    }
    const map = r.file ? await data(r.file) : r.votes;
    if (map) {
      const groups = Object.values(map);
      if (groups.length !== r.districts || groups.flat().length !== r.count)
        throw Error(r.id);
    }
  }
});

test("cover to register, district, refresh and archive", async ({ page }) => {
  await page.goto("/");
  await page.locator("#cover-index .er-open").click();
  const box = page.locator("#election-register");
  await expect(box.locator("table")).toBeVisible();
  const sel = (name, v) => box.locator("[name=" + name + "]").selectOption(v);
  await sel("year", "1987");
  await expect(box.locator("article")).toContainText("1987-08-15");
  await sel("year", "2025");
  await sel("kind", "罷免");
  await expect(box.locator("article dl")).toBeVisible();
  await sel("kind", "改選");
  await sel("year", "2026");
  await box.locator('[data-row="2026-C1"]').click();
  await box.locator(".er-data input").fill("高雄");
  await expect(box.locator("tbody tr")).toHaveCount(5);
  await expect(box.locator("tbody .elected-mark")).toHaveCount(1);
  await page.reload();
  await expect(box.locator(".er-table")).toContainText("高雄");
  await expect(box.locator("[name=year]")).toHaveValue("2026");
  expect(
    await box.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await sel("year", "2024");
  await box.locator(".er-action").first().click();
  await expect(
    page.locator("#archive-detail .archive-detail-title"),
  ).toBeVisible();
});
test("historical votes retain the right person and referendum links open", async ({
  page,
}) => {
  await page.goto("/about/?register=by-1999-11-06-0");
  const box = page.locator("#election-register");
  await expect(box.locator("article")).toContainText("137,106");
  await expect(box.locator("tbody tr")).toHaveCount(5);
  await box.locator("[name=level]").selectOption("待補票數");
  await expect(box.locator("article table")).toHaveCount(0);
  await box.locator("[name=level]").selectOption("");
  await box.locator("[name=kind]").selectOption("公投");
  await expect(box.locator("output")).toContainText("28");
  await box.locator(".er-action").click();
  await expect(page.locator("[data-rf-id]")).toHaveCount(29);
});
