import { test, expect } from "@playwright/test";

test.use({ channel: "chrome", reducedMotion: "reduce" });

test("hover readouts do not resize plots or replace marks under a stationary mouse", async ({page}) => {
  for (const [query,selector] of [
    ["l=county", '#map .county-geometries .geo[data-key="10007/000"]'],
    ["l=county&mode=chart&chart=bubble", "#scatter .bubble-unit .hit-area"],
    ["l=county&mode=chart&chart=bubble&dual=1", "#scatter .bubble-unit .hit-area"],
    ["l=town&mode=chart&chart=ternary", "#scatter .ternary-dot"],
    ["l=county&mode=chart&chart=scatter&distribution=scatter", "#scatter .scatter-dot"],
  ]) {
    await page.goto("/explore/?"+query);
    const mark=page.locator(selector).first();
    await expect(mark).toBeVisible();
    await page.mouse.move(4,4);
    await expect(page.locator(".map-workspace")).toHaveAttribute("data-layout-ready","true");
    const frame=page.locator("#map-host");
    const before=await frame.boundingBox();
    const hit=await page.locator(selector).evaluateAll(marks=>{
      for (const [index,el] of marks.entries()) {
        const {x,y,width,height}=el.getBoundingClientRect();
        const px=x+width/2, py=y+height/2;
        if(document.elementFromPoint(px,py)===el)return {index,px,py};
      }
      return null;
    });
    expect(hit,query).not.toBeNull();
    await page.mouse.move(hit.px,hit.py);
    await expect(page.locator(".linked-place")).not.toBeEmpty();
    // Sample consecutive paints with the cursor parked over the chart.
    const samples=await page.locator(selector).nth(hit.index).evaluate(async el=>{
      const positions=[];
      for(let i=0;i<16;i++){
        await new Promise(requestAnimationFrame);
        if(!el.isConnected)return [];
        const {x,y,width,height}=el.getBoundingClientRect();
        positions.push({x,y,width,height});
      }
      return positions;
    });
    expect(samples).toHaveLength(16);
    // The highlight may thicken the outline once, but its hit area and the
    // geometry on successive paints should not oscillate.
    expect(samples.slice(4),query).toEqual(Array(12).fill(samples[4]));
    expect(await frame.boundingBox()).toEqual(before);
  }
});
test.setTimeout(45000);

test("comparison preserves real zero and excludes missing, unopposed and incompatible values", async ({page}) => {
  await page.route("**/history-counties.json*", async route => {
    const response = await route.fetch();
    const json = await response.json();
    const {units} = json.elections.find(e => e.year === 2020);
    const isDpp = c => c.party === "民主進步黨";
    units["10018"].boundary_comparable = false;
    units["63000"].candidates = units["63000"].candidates.filter(c => !isDpp(c));
    units["65000"].available = false;
    units["66000"].candidates.find(isDpp).votes = null;
    units["10007"].candidates.find(isDpp).votes = 0;
    await route.fulfill({ response, json });
  });
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024&history-metric=dpp");
  await expect(page.locator(".county-history-pair")).toContainText("邊界不可比");
  for (const [code, label] of Object.entries({10018:"邊界不可比",63000:"至少一屆未提名此黨",65000:"缺資料",66000:"缺資料"})) {
    const shape = page.locator('.history-county-shape[data-year="difference"][data-county="'+code+'"]');
    await expect(shape).toHaveAttribute("data-status", label);
    expect(await shape.getAttribute("data-value")).toBeNull();
    await page.locator("#county-history-county").selectOption(code);
    await expect(page.locator(".history-delta")).toContainText(label);
    await expect(page.locator(".history-delta")).not.toContainText("個百分點");
  }
  await expect(page.locator('.history-county-shape[data-year="2020"][data-county="10007"]')).toHaveAttribute("data-value","0");
  await expect(page.locator('.history-county-shape[data-year="difference"][data-county="10007"]')).toHaveAttribute("data-status","可用");
});

test("county result stays in the national scope until choosing its town data", async ({page}) => {
  await page.goto("/explore/?l=county");
  await page.locator('#map .county-geometries [data-key="10007/000"]').click();
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await expect(page.locator("#plate-numbers")).toContainText("彰化縣");
  await page.locator("#atlas-plate nav button").filter({hasText:"完整結果"}).click();
  await expect(page.locator("#inspection-use-scope")).toBeInViewport();
  if (process.env.ATLAS_CAPTURE) await page.screenshot({path:".scratch/county-1440.png"});
  await page.locator("#inspection-use-scope").click();
  await expect(page.locator("#scope-summary")).toContainText("26／26");
  await expect(page.locator("#zoom-value")).toHaveText("1.0×");
  await page.locator("#research-summary").click();
  await expect(page.locator("#conditions-open")).toBeVisible();
  await expect(page.locator("#compare-open")).toBeVisible();
});

for (const width of [1280,1440]) {
  test("desktop map, inspection and county comparison at " + width, async ({ page, browser, baseURL }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const viewport = { width, height:width === 1280 ? 800 : 900 };
    await page.setViewportSize(viewport);
    const snap = async name => {
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (process.env.ATLAS_CAPTURE) await page.screenshot({path:".scratch/"+name+"-"+width+".png"});
    };
    await page.goto("/");
    await expect(page.locator(".cover-results")).toBeInViewport();
    await expect(page.locator(".home-discover")).toBeHidden();
    await page.goto("/?l=county");
    await expect(page.locator(".home-map-label .legend-parties")).toBeVisible();
    await expect(page.locator(".home-choice img.candidate-portrait")).toHaveCount(3);
    await page.locator(".home-choice img").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await page.locator(".analysis-layout").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
    const map = await page.locator(".map-workspace").boundingBox();
    const results = await page.locator("#home-summary").boundingBox();
    expect(map.width / width).toBeCloseTo(.7,1);
    expect(map.x + map.width).toBeLessThanOrEqual(results.x + 1);
    const legend = await page.locator(".home-map-label #legend").boundingBox();
    expect(legend.x + legend.width).toBeLessThan((await page.locator('[data-level=county]').boundingBox()).x);
    for (const item of [".inset-summary","#home-summary .home-results tbody tr","#home-summary .home-kpis"]) {
      for (const el of await page.locator(item).all()) await expect(el).toBeInViewport({ratio:0.98});
    }
    await expect(page.locator(".inset-summary")).toHaveCount(3);
    await snap("home");
    await expect(page.locator("#home-change tbody tr").first()).toBeVisible();
    await page.locator("#home-change").scrollIntoViewIfNeeded();
    await snap("tables");
    await page.goto("/");
    await page.locator("#search").fill("西屯区");
    await page.locator("#search-results button").filter({hasText:"西屯區"}).first().click();
    const full=page.locator("#atlas-plate nav button").filter({hasText:"完整結果"});
    await expect(page.locator("#plate-numbers")).toContainText("西屯區");
    await full.click();
    await expect(page.locator("#detail-title")).toHaveText("西屯區");
    await expect(page.locator("#scope-summary")).toContainText("368／368");
    await expect(page.locator("#inspection-status")).toContainText("範圍不變");
    await expect(page.locator("#zoom-value")).toHaveText("1.0×");
    await page.locator("#detail-result .candidate-portrait").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await snap("xitun");
    await page.locator(".atlas-nav a").filter({hasText:"歷屆比較"}).click();
    await page.locator("[open] [data-history-workspace=county]").click();
    await page.locator('[data-history-view=maps]').click();
    await page.locator("#county-history-county").selectOption({label:"新竹市"});
    await page.locator("#county-history-a").selectOption("2020");
    await page.locator("#county-history-b").selectOption("2024");
    await expect(page.locator(".county-history-pair")).toContainText(/新竹市.*2020.*2024.*個百分點/);
    await snap("hsinchu");
    await page.locator("#county-history-plus").click();
    await expect(page.locator(".history-county-shape.selected")).toHaveCount(3);
    await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:baseURL});
    await page.locator("#county-history-dialog .history-copy").click();
    await expect(page.locator("#county-history-dialog .history-copy")).toHaveText("已複製連結");
    const link=await page.evaluate(()=>navigator.clipboard.readText());
    expect(new URL(link).searchParams.get("history-camera")).toMatch(/^1\.5,/);
    const fresh=await browser.newPage({viewport, reducedMotion:"reduce"});
    try {
      await fresh.goto(link);
      await expect(fresh.locator("#county-history-county")).toHaveValue("10018");
      await expect(fresh.locator("#county-history-a")).toHaveValue("2020");
      await expect(fresh.locator("#county-history-b")).toHaveValue("2024");
      await expect(fresh.locator(".county-history-pair")).toHaveText(await page.locator(".county-history-pair").innerText());
      await expect.poll(()=>fresh.locator(".history-county-shape.selected").evaluateAll(nodes=>nodes.map(n=>n.parentNode.getAttribute("transform")))).toEqual(Array(3).fill(expect.stringContaining("scale(1.5)")));
    } finally {await fresh.close();}
    expect(errors).toEqual([]);
  });
}

test("linked geographic views keep the same selection and zoom",async ({page})=>{
  await page.goto("/explore/?l=county");
  await page.locator("#small-view-tab").click();
  await page.locator("#dual-view").click();
  await expect(page.locator(".small-map-layer")).toHaveCount(3);
  await page.locator("#zoom-in").click();
  await expect.poll(()=>page.locator(".small-map-layer").first().getAttribute("transform")).toMatch(/scale\(1\.[1-9]/);
  await page.locator("#small-reset").click();
  await expect(page.locator("#zoom-value")).toHaveText("1.0×");
  await page.locator("#small-zoom-in").click();
  await expect(page.locator("#zoom-value")).toHaveText("1.5×");
  await page.locator("#small-reset").click();
  await page.locator('#map .county-geometries [data-key="10007/000"]').click();
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await expect(page.locator("#linked-reading")).toContainText("彰化縣");
  await expect(page.locator(".small-readout").first()).toContainText("彰化縣");
  if(process.env.ATLAS_CAPTURE) await page.screenshot({path:".scratch/linked-1440.png"});
});
