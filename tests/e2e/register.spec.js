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
    rows.filter((r) => ["部分票數", "待補票數"].includes(r.status)),
  );
  expect(rows.filter((x) => x.kind === "罷免" && x.total)).toHaveLength(46);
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

test("the home index and legacy register links enter the main election picker", async ({ page }) => {
  await page.goto("/");
  await page.locator("#cover-index [data-all-polls]").click();
  const picker = page.locator(".election-picker[open]");
  await expect(picker).toBeVisible();
  await picker.locator('[name="year"]').selectOption("1987");
  await expect(picker.locator(".picker-results time").first()).toContainText("1987");
  await page.goto("/about/?register=all");
  await expect(picker).toBeVisible();
  await expect(page.locator("[data-workspace=about],[download]")).toHaveCount(0);
});

test("legacy historical result and referendum links remain usable", async ({ page }) => {
  await page.goto("/about/?register=by-1999-11-06-0");
  await expect(page.locator("#poll-page")).toContainText("137,106");
  await expect(page.locator(".poll-row[data-votes]")).toHaveCount(5);
  await page.goto("/about/?ballot=general-7");
  await expect(page.locator(".rf-summary")).toHaveAttribute("data-ballot", "general-7");
});

test("early returns reconcile to published counts without imputing missing votes", async () => {
  const rows = new Map((await data("index.json")).map((r) => [r.id, r]));
  const totals = {
    "1992-12-19": [9488772, 30, 6],
    "1995-12-02": [9442136, 30, 6],
    "1996-03-23": [10428388, 80, 20],
    "1998-12-05": [10035829, 41, 8],
    "2001-12-01": [10327855, 41, 8],
    "2004-12-11": [9717359, 41, 8],
  };
  for (const [date, expected] of Object.entries(totals)) {
    const table = rows.get("allocation-" + date).allocation;
    expect(
      [1, 2, 3].map((i) => table.reduce((n, row) => n + row[i], 0)),
    ).toEqual(expected);
  }
  for (const [i, votes] of [26029, 5880, 852, 2094].entries()) {
    const r = rows.get("by-1999-09-26-" + i);
    expect(
      Object.values(r.votes)
        .flat()
        .reduce((n, c) => n + c[3], 0),
    ).toBe(votes);
    expect(r.poll[1] - r.poll[2]).toBe(votes);
  }
  const recall = rows.get("recall-4");
  expect(recall.total).toEqual({
    yes: 68239,
    no: 10009,
    eligible: 914623,
    invalid: 686,
  });
  expect(recall.passed).toBe(false);
  const local = await data("hist-18789-1990-01-20.json");
  const taipei = Object.entries(local)
    .filter(([a]) => a.startsWith("臺北縣"))
    .flatMap(([, v]) => v);
  expect(taipei).toHaveLength(152);
  expect(taipei.reduce((n, c) => n + c[3], 0)).toBe(1126306);
  expect(taipei.filter((c) => c[4] === "是")).toHaveLength(65);
  const next = await data("hist-18789-1994-01-29.json");
  const eight = Object.keys(next).find((a) => a.startsWith("臺北縣第八"));
  expect(next[eight].reduce((n, c) => n + c[3], 0)).toBe(65020);
  for (const r of rows.values()) {
    for (const [link, label] of r.references || []) {
      expect(new URL(link).protocol).toBe("https:");
      expect(label).toBeTruthy();
    }
    if (r.status === "待補票數")
      expect(r.votes || r.total || r.file).toBeFalsy();
    if (r.winnersOnly) expect(r.status).toBe("部分票數");
  }
});

test("historical allocation and incomplete returns keep their denominators", async ({ page }) => {
  await page.goto("/about/?register=allocation-2004-12-11");
  await expect(page.locator(".poll-sheet")).toContainText("9,717,359");
  await expect(page.locator(".poll-row[data-votes]")).toHaveCount(10);
  await page.goto("/about/?register=hist-18789-1994-01-29");
  await page.locator("#poll-search").fill("盧志權");
  await expect(page.locator("#poll-detail")).toContainText(/不計比例|不计比例/);
  await expect(page.locator("#poll-detail .poll-row strong").first()).toBeEmpty();
});

test("unreported by-election votes never become zero or a false denominator", async ({ page }) => {
  const id = "by-2004-07-17-0";
  const groups = Object.values(await data(id + ".json"));
  expect(groups.flat()).toHaveLength(47);
  expect(groups.flat().filter(c => c[3] == null)).toHaveLength(29);
  await page.goto("/about/?register=by-2007-04-15-0");
  const sheet = page.locator(".poll-sheet");
  await expect(sheet.locator(".poll-row[data-votes]")).toHaveCount(5);
  await expect(sheet.locator('.poll-row[data-votes=""]')).toHaveCount(4);
  await expect(sheet.locator(".poll-row strong").first()).toBeEmpty();
});
