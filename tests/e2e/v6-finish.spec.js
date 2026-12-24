import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("map results open the same comparison row, party stacks account for every county", async ({ page }) => {
  await page.goto("/explore/?l=county&r=63000%2F000");
  await expect(page.locator(".plate-tally")).toHaveCount(3);
  await expect(page.locator(".plate-tally").first()).toContainText("587,899");
  await page.locator(".plate-rank").click();
  await expect(page.locator('[data-ac-row="63000/000"]')).toHaveAttribute("aria-pressed","true");
  const total = await page.locator("#ac-hist i b").evaluateAll(nodes =>
    nodes.reduce((sum,n) => sum + Number(n.style.flexGrow),0));
  expect(total).toBe(22);
});

test("focus changes the camera, not the universe, and restores from the URL", async ({page})=>{
  await page.goto("/explore/?chart=scatter&distribution=scatter");
  await page.locator("#scatter-focus").click();
  const focus = page.locator(".scatter-count");
  await expect(focus).toContainText("337／368");
  await expect(page).toHaveURL(/plot-focus=1/);
  await page.reload();
  await expect(focus).toContainText("337／368");
  await expect(page.locator("#scope-summary")).toContainText("368／368");
  await page.locator("#scatter-focus").click();
  await expect(focus).toBeHidden();
  await expect(page.locator(".scatter-dot")).toHaveCount(368);
});

test("party groups keep exactly one equally sized cell per region", async ({page})=>{
  await page.goto("/explore/?chart=hex&hex-layout=party");
  const panels=page.locator("#scatter .hex-county-title");
  await expect(panels).toHaveCount(3);
  expect(await panels.locator("text:last-child").allTextContents()).toEqual(["236","128","4"]);
  const cells=page.locator("#scatter .alternative-stage .unit");
  await expect(cells).toHaveCount(368);
  expect(await cells.evaluateAll(ns=>new Set(ns.map(n=>n.dataset.regionKey)).size)).toBe(368);
  expect(await cells.evaluateAll(ns=>new Set(ns.map(n=>n.querySelector("path").getAttribute("d"))).size)).toBe(1);
  await cells.first().hover();
  await expect(page.locator(".unit.other-winner")).toHaveCount(132);
  await page.mouse.move(1,1);
  await expect(page.locator(".unit.other-winner")).toHaveCount(0);
});

test("cumulative curve points to the ranked bubble and can pin it", async ({page})=>{
  await page.goto("/explore/?chart=bubble&bubble-layout=geo");
  const chart=page.locator(".coverage-hit");
  await expect(chart).toBeVisible();
  const {width,height} = await chart.boundingBox();
  const position={x:width/2, y:height/2};
  await chart.hover({position});
  await expect(page.locator(".coverage-caption")).toContainText("184");
  const name = await page.locator(".bubble-reading h3").innerText();
  await chart.click({position});
  await page.mouse.move(2,2);
  await expect(page.locator(".bubble-reading h3")).toHaveText(name);
  await expect(page).toHaveURL(/[?&]r=/);
});

test("long township canvas fits readable and proportional disks within counties", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/explore/?l=town&chart=bubble&bubble-layout=county");
  const disks = page.locator(".bubble-unit");
  const county = page.locator("#bubble-county-label select");
  await expect(disks).toHaveCount(368);
  await expect(page.locator(".county-bubble-map path[data-county]")).toHaveCount(22);
  await expect(page.locator(".county-bubble-map .bubble-island-name")).toHaveCount(3);
  await expect(page.locator(".county-detail")).toHaveCount(0);
  expect(await disks.evaluateAll(nodes => {
    const radii = nodes.map(node => +node.dataset.radius).sort((a, b) => a - b);
    return radii.at(-1) / radii[184];
  })).toBeGreaterThan(4);
  expect(await disks.evaluateAll(nodes => Math.max(...nodes.map(node => +node.dataset.radius)))).toBeGreaterThan(10);
  await expect(page.locator(".bubble-location-key")).toBeVisible();
  const height = await page.locator("#scatter").evaluate(el => el.clientHeight);
  expect(height).toBeGreaterThan(1200);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
  await expect(page.locator(".bubble-reading")).toBeInViewport();
  await page.evaluate(() => scrollTo(0, 0));
  const proportions = () => disks.evaluateAll(nodes => nodes.map(g =>
    Number(g.querySelector(".unit-shape").getAttribute("r")) ** 2 / Number(g.dataset.votes)));
  const all = await proportions();
  expect(Math.max(...all) / Math.min(...all)).toBeCloseTo(1, 9);
  const smallest = await disks.evaluateAll(nodes => nodes.reduce((a,b) =>
    +a.dataset.votes < +b.dataset.votes ? a : b).dataset.regionKey);
  await expect(page.locator(".bubble-unit[data-region-key='"+smallest+"'] .bubble-location")).toBeVisible();
  await county.selectOption("65000");
  await expect(disks).toHaveCount(29);
  await expect(page).toHaveURL(/[?&]c=65000/);
  const local = await proportions();
  expect(await page.locator("#scatter").evaluate(el => el.clientHeight)).toBeLessThan(height);
  expect(local[0]).toBeGreaterThan(all[0]);
  expect(Math.max(...local) / Math.min(...local)).toBeCloseTo(1, 9);
  await page.reload();
  await expect(county).toHaveValue("65000");
  await county.selectOption("");
  await expect(disks).toHaveCount(368);
});

test("desktop chart menu switches directly between icon-labelled statistical views", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/explore/?chart=bubble&bubble-layout=county");
  const tabs = page.locator(".atlas-tabs");
  const menu = tabs.locator(".distribution-menu > summary");
  await expect(tabs.locator('[data-chart="bubble"]')).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.locator('[data-chart="ternary"]')).toBeVisible();
  for (const mode of ["swarm", "scatter", "histogram", "ecdf", "box", "dumbbell"]) {
    const tab = tabs.locator('[data-distribution-tab="' + mode + '"]');
    await menu.click();
    await expect(tab).toBeVisible();
    await expect(tab.locator("svg")).toBeVisible();
    await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => {
      const query = new URL(page.url()).searchParams;
      return [query.get("chart"), query.get("distribution") || "swarm"];
    }).toEqual(["scatter", mode]);
    await expect(page.locator("#distribution-filter")).toBeHidden();
  }
  await page.reload();
  await expect(tabs.locator('[data-distribution-tab="dumbbell"]')).toHaveAttribute("aria-pressed", "true");
  await page.goto("/explore/?dual=1&chart=scatter&distribution=box");
  const pane = page.locator("#pane-chart-type");
  await expect(pane).toHaveValue("distribution:box");
  await pane.selectOption("distribution:scatter");
  await expect(pane).toHaveValue("distribution:scatter");
  await expect(page.locator("#axes-control")).toBeVisible();
  await expect(page.locator("#distribution-filter")).toBeHidden();
  await page.goto("/explore/?e=legislator&chart=scatter");
  await menu.click();
  await expect(tabs.locator('[data-distribution-tab="swarm"]')).toBeVisible();
  await expect(tabs.locator('[data-distribution-tab="box"]')).toBeHidden();
});

test("bubble fit mode displays all circles on one screen and restores the long page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/explore/?l=town&chart=bubble&bubble-canvas=fit");
  const canvas = page.locator("#bubble-canvas");
  await expect(canvas).toHaveValue("fit");
  await expect(page.locator(".bubble-unit")).toHaveCount(368);
  const fit = await page.locator("#scatter").evaluate(el => el.getBoundingClientRect().bottom);
  expect(fit).toBeLessThanOrEqual(721);
  await page.reload();
  await expect(canvas).toHaveValue("fit");
  await canvas.selectOption("tall");
  await expect.poll(() => page.evaluate(() => document.scrollingElement.scrollHeight)).toBeGreaterThan(1400);
});

test("cover index is a calendar and the referendum uses page scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await expect(page.locator("#cover-index tbody tr")).toHaveCount(4);
  await expect(page.locator(".cover-credit,.cover-scale,.cover-legend strong")).toHaveCount(0);
  await page.locator('#cover-index a[data-id="president_2020"]').click();
  await expect(page.locator("#cover-election > span")).toHaveText("2020");
  await page.locator(".atlas-nav [data-workspace=referendum]").click();
  await expect(page.locator(".rf-sheet")).toBeVisible();
  await page.mouse.move(1000,500);
  await page.mouse.wheel(0,560);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
});

test("parliament shows a colour portrait for each seat category", async ({ page }) => {
  await page.goto("/explore/?e=legislator&chart=small");
  const seats = page.locator(".seat-dot[data-member-id]");
  await expect(seats).toHaveCount(113);
  for (const kind of ["區域", "不分區", "平地原住民", "山地原住民"]) {
    const seat = page.locator(`.seat-dot[data-member-id^="${kind}:"]`).first();
    await seat.click();
    const face = page.locator("#detail-title .candidate-portrait");
    await expect(face).toBeVisible();
    await expect.poll(() => face.evaluate(img => img.complete && img.naturalWidth > 0)).toBeTruthy();
    await expect(face).not.toHaveAttribute("src", /default\.svg/);
  }
});

test("dumbbell order preserves the selected cohort across a reload",async({page})=>{
  await page.goto("/explore/?chart=scatter&distribution=dumbbell");
  const keys=()=>page.locator(".dumbbell-row").evaluateAll(ns=>ns.map(n=>n.dataset.regionKey));
  await expect(page.locator(".pair-delta").first()).toBeVisible();
  const before=await keys();
  await page.locator("#stats-order").selectOption("gap");
  await expect(page).toHaveURL(/pair-order=gap/);
  await page.reload();
  await expect(page.locator("#stats-order")).toHaveValue("gap");
  const order=await keys();
  expect(order).not.toEqual(before);
  expect([...order].sort()).toEqual([...before].sort());
  const gaps=(await page.locator(".pair-delta").allTextContents()).map(v=>Math.abs(Number(v.replace("−","-"))));
  expect(gaps.every((n,i)=>i===0 || n<=gaps[i-1])).toBeTruthy();
});

test("county time rail uses the selected series and hides for categorical data",async({page})=>{
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024&history-metric=dpp");
  await page.locator("#expand-years").click();
  await expect(page.locator(".edition-series circle")).toHaveCount(8);
  await expect(page.locator('[data-edition-year="2020"]')).toHaveAttribute("data-rate","55.26%");
  await expect(page.locator('[data-edition-year="2024"]')).toHaveAttribute("data-rate","34.79%");
  await page.locator("#county-history-metric").selectOption("winner");
  await expect(page.locator(".edition-series")).toHaveCount(0);
});

for (const width of [1280,1440]) test("map header leaves northern counties clickable "+width, async({page})=>{
  await page.setViewportSize({width,height:width===1280?720:900});
  await page.goto("/");
  await page.locator(".cover-enter").click();
  await expect(page.locator("#atlas-plate")).toBeVisible();
  for(const code of ["63000","10017","65000"]) {
    const county=page.locator('#map .county-geometries .geo[data-key="'+code+'/000"]');
    await county.click();
    await expect.poll(()=>new URL(page.url()).searchParams.get("r")).toBe(code+"/000");
    await expect(page.locator("#scope-summary")).toContainText("22／22");
  }
});
