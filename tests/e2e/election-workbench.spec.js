import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("all index entries are selectable in the main analysis workspace", async ({
  page,
  request,
}) => {
  const index = await (await request.get("/election-index.json")).json();
  const archives = await (await request.get("/archive-catalog.json")).json();
  const ballots = await (await request.get("/referendum.json")).json();
  expect(new Set(index.flatMap((entry) => entry.local || []))).toEqual(
    new Set(
      archives.entries
        .filter((e) => !/^(村里長|鄉鎮市長|鄉鎮市民代表)/.test(e.office))
        .map((entry) => entry.id),
    ),
  );
  expect(index).toHaveLength(292);
  expect(index.filter((e) => e.parts)).toHaveLength(4);
  expect(index.filter((entry) => entry.ballot)).toHaveLength(ballots.length);
  await page.goto("/explore/");
  const options = page.locator("#election option");
  await expect(
    page.locator('#election option[value="catalog-mayors-2026"]').first(),
  ).toBeAttached();
  const actual = await options.evaluateAll((items) =>
    items.map((item) => item.value),
  );
  expect(
    index
      .map((item) => item.workbench.election || "catalog-" + item.id)
      .filter((id) => !actual.includes(id)),
  ).toEqual([]);

  await page.locator(".election-lookup").click();
  const picker = page.locator(".election-picker");
  await expect(picker.locator("output")).toContainText(String(index.length));
  await picker.locator('[name="type"]').selectOption("省級選舉");
  await picker.locator('[name="year"]').selectOption("1989");
  await picker.locator('[name="region"]').selectOption("臺北縣");
  await picker
    .locator('[data-picker-id="catalog-hist-18795-1989-12-02"]')
    .click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-election",
    "catalog-hist-18795-1989-12-02",
  );
  await expect(page.locator("#poll-region")).toHaveValue("臺北縣");
  await expect(page.locator("#poll-detail")).toContainText(/臺北縣|台北县/);
  await expect(page.locator(".poll-sheet .elected-mark").first()).toBeVisible();
  await expect(page.locator(".atlas-tabs")).not.toBeVisible();
});

test("2020 regional contests use the standard map and statistical graphics", async ({
  page,
}) => {
  const id = "catalog-be404784efb488c1004009663c892e18";
  await page.goto("/explore/?e=" + id);
  await expect(page.locator(".town-geometries > path.geo")).toHaveCount(73);
  await expect(page.locator(".scope-statistics")).toHaveText(/73／73/);

  await page.goto(
    "/explore/?e=" + id + "&chart=scatter&distribution=histogram",
  );
  const bins = page.locator("#scatter .histogram-bin");
  await expect(
    page.locator('#scatter .histogram-bin:not([data-count="0"])').first(),
  ).toBeVisible();
  expect(
    await bins.evaluateAll((nodes) =>
      nodes.reduce((sum, node) => sum + +node.dataset.count, 0),
    ),
  ).toBe(73);
  await expect(page.locator("#scatter [data-axis=margin]")).toBeVisible();
  await page.goto("/explore/?e=" + id + "&chart=scatter&distribution=ecdf");
  await expect(page.locator("#scatter .ecdf-dot")).toHaveCount(73);
  await expect(page.locator("#scatter [data-axis=margin]")).toBeVisible();
});

test("old URLs enter the workspace, with truthful results for nongeographic and partial records", async ({
  page,
}) => {
  await page.goto("/elections/?contest=general-1");
  await expect(page.locator(".rf-summary")).toHaveAttribute(
    "data-ballot",
    "general-1",
  );
  await expect(page.locator(".rf-summary img")).toHaveCount(0);
  await page.goto("/explore/?e=catalog-indirect-1990-03-22");
  await expect(page.locator("#poll-page")).toContainText("602");
  await expect(page.locator("#poll-page")).toContainText("93.77");
  await expect(page.locator("#map .geo")).toHaveCount(0);

  await page.goto("/explore/?e=catalog-2026-C1");
  await expect(page.locator("body")).toHaveAttribute(
    "data-election",
    "catalog-mayors-2026",
  );
  await expect(page.locator("#poll-list button")).toHaveCount(6);
  await page.locator("#poll-part").selectOption("");
  await expect(page.locator("#poll-list button")).toHaveCount(22);
  await page.goto("/explore/?e=catalog-by-1997-01-19-0");
  await expect(page.locator(".poll-notice")).toBeVisible();
  await expect(page.locator("#poll-page")).not.toContainText("0／0");
  await page.goto("/explore/?e=catalog-a81f464aaf7ca8e");
  await expect(page.locator("#poll-page")).toContainText(/未列入/);
  await expect(page.locator(".atlas-tabs")).not.toBeVisible();
});

test("unified mayor results and dated rerun link both ways", async ({
  page,
}) => {
  await page.goto("/explore/?e=mayor_2022");
  await expect(page.locator(".scope-statistics")).toHaveText(/22／22/);
  await page.locator(".poll-returns").click();
  await expect(page.locator("#poll-list button")).toHaveCount(22);
  await page
    .locator("#poll-list button")
    .filter({ hasText: /嘉義市|嘉义市/ })
    .click();
  await expect(page.locator("#poll-detail")).toContainText("93,813");
  await page.reload();
  await expect(page.locator("#poll-detail")).toContainText("93,813");
  await page.locator("#poll-detail a").first().click();
  await expect(page.locator("#poll-page time")).toHaveText("2022 / 12 / 18");
  await expect(page.locator(".poll-row[data-votes]")).toHaveCount(5);
});

test("historical district omissions are explicit and excluded from percentage comparisons", async ({
  page,
}) => {
  for (const [id, coverage] of [
    ["hist-18846-1989-12-02", "28 / 34"],
    ["hist-18789-1994-01-29", "183 / 188"],
    ["8178fcf3d7aabd51203614f208b75031", "144 / 149"],
  ]) {
    await page.goto("/explore/?e=catalog-" + id);
    await expect(page.locator("#poll-visual output")).toContainText(coverage);
    await page
      .locator("#poll-list button")
      .filter({ hasText: /部分票[數数]/ })
      .first()
      .click();
    await expect(page.locator("#poll-detail .poll-note")).toBeVisible();
    await expect(
      page.locator("#poll-detail .poll-row strong").first(),
    ).toHaveText("");
    await expect(page.locator("#poll-detail")).not.toContainText("NaN");
  }
});
test("referendums and recalls keep verdicts and never become candidates, even from old chart URLs", async ({
  page,
}) => {
  for (const [id, target] of [
    ["general-22", ".rf-summary"],
    ["recall-0", ".recall-board"],
  ]) {
    await page.goto("/explore/?e=catalog-" + id + "&chart=hex");
    const scope = page.locator(target);
    await expect(scope).toContainText(/通[過过]/);
    await expect(scope.locator("img,.elected-mark")).toHaveCount(0);
    await expect(page.locator(".atlas-tabs:visible")).toHaveCount(0);
    await expect(page.locator("#rf-download,#rf-link,#poll-copy,[download]")).toHaveCount(0);
    if (id === "recall-0") await expect(page.locator(".recall-portrait")).toBeVisible();
  }
});

test("results and maps preserve a viewed county without changing the entire election scope", async ({
  page,
}) => {
  await page.goto("/explore/?e=mayor_2022&results=1");
  await expect(page.locator(".poll-mast a")).not.toHaveAttribute(
    "href",
    /locate=/,
  );
  await page
    .locator("#poll-list button")
    .filter({ hasText: /嘉[義义]市/ })
    .click();
  await page.locator(".poll-mast a").click();
  await expect(page.locator("#plate-numbers header")).toContainText(
    /嘉[義义]市/,
  );
  await expect(page.locator(".scope-statistics")).toContainText("22／22");
  await page.locator(".poll-returns").click();
  await expect(page.locator("#poll-detail")).toContainText("93,813");
  await page.goto("/explore/?e=mayor_2022&l=town");
  await expect(page.locator(".scope-statistics")).toContainText("368／368");
  await page.reload();
  await expect(page.locator(".scope-statistics")).toContainText("368／368");
});

test("indirect elections show a ballot composition using all cast votes", async ({ page }) => {
  await page.goto("/explore/?e=catalog-indirect-1990-03-21");
  const composition = page.locator(".indirect-ballot");
  await expect(composition).toBeVisible();
  await expect(composition).toContainText("668");
  await expect(composition).toContainText("641");
  await expect(composition).toContainText("95.96%");
  await expect(composition).toContainText("27");
  await expect(composition).toContainText("4.04%");
  await expect(page.locator("#poll-copy,[download]")).toHaveCount(0);
});
