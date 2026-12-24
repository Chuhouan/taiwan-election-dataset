import { test, expect } from "@playwright/test";

const cn = process.env.ATLAS_PREVIEW_PORT === "4174";
test.use({channel:"chrome",reducedMotion:"reduce"});
test.afterEach(async ({page})=>{
  if(!page.isClosed()) expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("eight cover bars select their own results, then the catalogue filters by year", async ({page})=>{
  await page.goto("/");
  const years = page.locator(".cover-series button");
  await expect(years).toHaveCount(8);
  const names = cn
    ? ["李登辉","陈水扁","陈水扁","马英九","马英九","蔡英文","蔡英文","赖清德"]
    : ["李登輝","陳水扁","陳水扁","馬英九","馬英九","蔡英文","蔡英文","賴清德"];
  for (const [i,name] of names.entries()){
    await years.nth(i).click();
    await expect(years.nth(i)).toHaveAttribute("aria-pressed","true");
    await expect(page.locator("#cover-election")).toContainText(String(1996+i*4));
    await expect(page.locator(".cover-name strong")).toHaveText(name);
  }
  await page.locator(".election-lookup").click();
  const dates = page.locator(".picker-results time");
  await expect(dates.first()).toBeVisible();
  const total = await dates.count();
  await page.locator(".picker-years summary").click();
  await page.locator('.picker-timeline [data-year="2024"]').click();
  await expect(dates.first()).toBeVisible();
  expect((await dates.allTextContents()).every(d=>d.startsWith("2024"))).toBe(true);
  await page.locator(".picker-clear").click();
  await expect(dates).toHaveCount(total);
});

test("inspection and direct candidate comparison keep the county in place",async ({page})=>{
  await page.goto("/explore/?e=president&l=county&chart=map");
  const county=page.locator('#map .county-geometries .geo[data-key="10007/000"]');
  await expect(county).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const first=await county.boundingBox();
  await county.click();
  await page.mouse.move(3,3);
  const plate=page.locator("#plate-numbers");
  await expect(plate.locator("header strong")).toContainText("彰化");
  await plate.locator('[data-show-share="柯文哲"]').click();
  await expect(plate.locator(".plate-lead")).toContainText("柯文哲");
  await plate.locator(".plate-reset").click();
  await expect(plate.locator(".plate-reset")).toHaveCount(0);
  await expect(plate.locator("header strong")).toContainText("彰化");
  const after=await county.boundingBox();
  for (const k of ["x","y","width","height"]) expect(Math.abs(first[k]-after[k])).toBeLessThan(1);
});

test("combined seats use all 113 members and reset without changing the chamber",async ({page})=>{
  await page.goto("/explore/?e=legislator&chart=small");
  const party = page.locator("#legend [data-seat-party]");
  await party.filter({hasText:cn ? "国民党" : "國民黨"}).click();
  const summary = page.locator(".seat-sum");
  await expect(summary).toContainText(cn ? "试算 52 / 113 席" : "試算 52 / 113 席");
  await party.filter({hasText:cn ? "民众党" : "民眾黨"}).click();
  await expect(summary).toContainText(cn ? "试算 60 / 113 席" : "試算 60 / 113 席");
  await expect(page.locator(".seat-dot.seat-trial-off")).toHaveCount(53);
  await expect(page.locator(".seat-dot.seat-muted")).toHaveCount(0);
  await summary.locator("button").click();
  await expect(page.locator(".seat-dot:not(.seat-trial-off)")).toHaveCount(113);
});

test("referendum gaps use unrounded valid votes and survive a reload",async({page,request})=>{
  const all=await (await request.get("/referendum.json")).json();
  const record=all.find(r=>r.kind==="general"&&r.number===22);
  const rate=r=>r.yes/(r.yes+r.no);
  await page.goto("/explore/?e=catalog-general-22");
  await page.locator(".rf-difference").click();
  const rows=page.locator(".rf-row");
  await expect(rows).toHaveCount(record.regions.length);
  for (const [i,v] of await rows.evaluateAll(els=>els.map(n=>[+n.dataset.rfPosition,Number(n.querySelector("b").textContent)]))){
    expect(v).toBe(Number((100*(rate(record.regions[i])-rate(record.total))).toFixed(2)));
  }
  await expect(page).toHaveURL(/rf-view=gap/);
  await page.reload();
  await expect(page.locator(".rf-difference")).toHaveAttribute("aria-pressed","true");
});

test("each distribution counts the same 368 regions as the ternary plot",async({page})=>{
  await page.goto("/explore/?e=president&l=town&chart=ternary&detail=0&ternary-focus=0");
  for(const [width,height] of [[1440,900],[1280,720]]){
    await page.setViewportSize({width,height});
    const bars=page.locator(".ternary-histograms rect");
    await expect(bars).toHaveCount(60);
    await expect.poll(()=>bars.evaluateAll(nodes=>[0,1,2].map(i=>nodes.slice(i*20,i*20+20).reduce((n,b)=>n+b.__data__.length,0)))).toEqual([368,368,368]);
  }
});

test("multi-member bars locate the corresponding candidate",async({page})=>{
  await page.goto("/explore/?e=catalog-2026-T2&district=新竹市+·+第01選舉區");
  const bar=page.locator(".field-bars button").last();
  const name=(await bar.getAttribute("aria-label")).split(" · ")[0];
  await bar.click();
  await expect(page.locator(".poll-row.poll-focused")).toContainText(name);
});

test("county trend strip and year tag track the same year",async({page})=>{
  await page.goto("/explore/?e=president&mode=history&history-region=matrix&history-county=10018&history-a=2020&history-b=2024");
  await expect(page.locator(".matrix-trends>g")).toHaveCount(22);
  const year=page.locator(".history-matrix-years .tick text.trace");
  await expect(year).toHaveText("2024");
  await page.locator(".matrix-trends>g").first().locator("rect").nth(6).hover();
  await expect(year).toHaveText("2020");
  await expect(page.locator("#county-history-readout")).toContainText("2020");
  await page.mouse.move(3,3);
  await expect(year).toHaveText("2024");
});

test("long archive lists scroll independently without pushing sources off screen",async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto("/explore/?mode=history&archive=all&archive-year=all");
  await expect(page.locator(".archive-entry")).toHaveCount(144);
  await expect(page.locator("#archive-chart")).toBeVisible();
  await page.locator(".archive-entry").last().scrollIntoViewIfNeeded();
  await expect(page.locator(".archive-footer")).toBeInViewport();
  expect(await page.locator("#archive-entries").evaluate(n=>n.scrollTop)).toBeGreaterThan(0);
  expect(await page.locator("#archive-detail").evaluate(n=>n.scrollTop)).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeLessThanOrEqual(721);
});

test("map marks restore from the link, change modes and do not intercept clicks",async ({page})=>{
  await page.goto("/explore/?e=president&l=town&chart=map");
  await expect(page.locator("#map .atlas-relief")).toHaveCount(1);
  const style = id => page.locator(`[data-map-style="${id}"]`);
  await expect(page.locator(".map-style-options button:visible")).toHaveCount(5);
  await style("margin").click();
  await expect(page.locator("#map")).toHaveAttribute("data-art","margin");
  await style("dots").click();
  const image=page.locator("#map .art-marks image");
  await expect(image).toHaveAttribute("data-count",/^[1-9]\d{4}$/);
  const dots=await image.getAttribute("data-count");
  await page.reload();
  await expect(image).toHaveAttribute("data-count",dots);
  await style("peaks").click();
  await expect(page.locator("#map .art-marks > *").first()).toBeAttached();
  await expect(page.locator("#map .art-marks")).toHaveCSS("pointer-events","none");
  await style("area").click();
  await style("symbols").click();
  await expect(style("symbols")).toHaveAttribute("aria-pressed", "true");
  await style("area").click();
  await expect(page.locator("#map .art-marks")).toHaveCount(0);
});

test("the 113-seat majority line clears each representative",async({page})=>{
  await page.goto("/explore/?e=legislator&chart=small&detail=0");
  await expect(page.locator(".seat-dot")).toHaveCount(113);
  const split=await page.locator(".majority-rule").evaluate(rule=>{
    const x=+rule.getAttribute("x1"),dots=[...document.querySelectorAll(".seat-dot")];
    return [dots.filter(c=>+c.getAttribute("cx")<x).length,
      dots.every(c=>Math.abs(x-c.getAttribute("cx"))>+c.getAttribute("r")+1)];
  });
  expect(split).toEqual([57,true]);
  await expect(page.locator("body")).not.toContainText("無單一政黨過半");
});

test("single views restore their own scope and only copy another scope on request", async ({ page }) => {
  await page.goto("/explore/?e=president&l=town&c=63000&r=63000%2F010&inspect=1");
  const region = page.locator("#chart-region");
  const tab = chart => page.locator(`.atlas-tabs [data-chart="${chart}"]`);
  await expect(region).toHaveValue("63000");
  await tab("hex").click();
  await expect(page.locator("body")).toHaveAttribute("data-chart","hex");
  await expect(region).toHaveValue("");
  await expect(page.locator("button[data-level=county]")).toBeVisible();
  await page.locator("#take-view-scope").click();
  await expect(region).toHaveValue("63000");
  await page.selectOption("#chart-region","10018");
  await tab("bubble").click();
  await expect(page.locator("body")).toHaveAttribute("data-chart","bubble");
  await expect(region).toHaveValue("");
  await expect(page.locator("button[data-level=town]")).toBeVisible();
  await page.reload();
  await expect(region).toHaveValue("");
  await tab("map").click();
  await expect(page.locator("body")).toHaveAttribute("data-chart","map");
  await expect(region).toHaveValue("63000");
  await expect(page.locator("button[data-level=town]")).toHaveClass(/active/);
  await tab("hex").click();
  await expect(region).toHaveValue("10018");
  await expect(page.locator("button[data-level=town]")).toHaveClass(/active/);
});

test("scope stays above the map and floating styles clear its land at narrow desktop widths", async ({ page }) => {
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/explore/?e=president&chart=map&l=town&detail=0");
    await expect(page.locator(".map-style-options button:visible")).toHaveCount(5);
    await page.locator(".atlas-tabs [data-chart=hex]").click();
    await page.locator(".atlas-tabs [data-chart=map]").click();
    await expect(page.locator("#take-view-scope")).toBeVisible();
    const bounds = await page.evaluate(() => {
      const map = document.querySelector("#map").getBoundingClientRect();
      return [".view-scope-tools", ".map-appearance"].map(selector => {
        const box = document.querySelector(selector).getBoundingClientRect();
        const coast = Math.max(...[...document.querySelectorAll("#map .geo")].map(n=>n.getBoundingClientRect().bottom));
        return box.top >= 0 && box.right <= innerWidth &&
          (selector===".view-scope-tools" ? box.bottom<=map.top : box.top>=coast-1 && box.bottom<=map.bottom);
      });
    });
    expect(bounds).toEqual([true, true]);
  }
});

test("town hexagons use unique cells and place north and south in geographic order", async ({ page }) => {
  await page.goto("/explore/?e=president&chart=hex&l=town&hex-layout=geo&detail=0");
  const svg = page.locator("#scatter");
  await expect(svg).toHaveAttribute("data-hex-geography", "relative");
  await expect(svg.locator(".unit")).toHaveCount(368);
  const layout = await svg.locator(".unit").evaluateAll(units => {
    const marks = units.map(u => u.__data__);
    const y = county => {
      const group = marks.filter(m => m.r.county === county);
      return group.reduce((sum, m) => sum + m.y, 0) / group.length;
    };
    return [new Set(marks.map(m => [m.x, m.y].join(","))).size, y("63000") < y("10013")];
  });
  expect(layout).toEqual([368, true]);
});

test("crowded ballots keep every column in the plot and the last bar opens its own result", async ({page}) => {
  for (const width of [1100,1280]) {
    await page.setViewportSize({width,height:720});
    for (const [key,n] of [["dbf33acb7a3fdbef8add05a981734a75",32], ["hist-18789-1990-01-20",28]]) {
      await page.goto("/explore/?e=catalog-" + key);
      const bars = page.locator(".field-bars button");
      await expect(bars).toHaveCount(n);
      expect(await bars.evaluateAll(items => {
        const box = items[0].parentElement.getBoundingClientRect();
        return items.every(b => {
          const r = b.getBoundingClientRect();
          return r.width > 0 && r.left >= box.left-1 && r.right <= box.right+1;
        });
      })).toBe(true);
      const name = (await bars.last().getAttribute("aria-label")).split(" · ")[0];
      await bars.last().click();
      await expect(page.locator(".poll-row.poll-focused")).toContainText(name);
    }
  }
});

test("three, 34 and 300 seats fit the first viewport along with the ballot total", async ({page}) => {
  await page.setViewportSize({width:1280,height:720});
  for (const [key,n] of [["catalog-9f382748c91a4096d8a4f203530a57ab",3],["partylist_2024",34],["catalog-e479e53600167be4d5a9a9ac82948b3b",300]]) {
    await page.goto("/explore/?e="+key);
    const seats = page.locator("#poll-visual > .poll-seats .poll-seat-arc circle");
    await expect(seats).toHaveCount(n);
    expect(await seats.evaluateAll(dots=>dots.every(dot=>{
      const box = dot.getBoundingClientRect();
      return box.top>=0 && box.bottom<=innerHeight && box.left>=0 && box.right<=innerWidth;
    }))).toBe(true);
    await expect(page.locator(".poll-sheet").first()).toBeInViewport();
  }
});

test("symbol maps follow the metric and labels stay above the marks",async({page})=>{
  await page.goto("/explore/?e=president&chart=map&m=turnout&l=town&map-encoding=symbols");
  const symbols=page.locator(".vote-symbol");
  await expect(symbols).toHaveCount(368);
  const palette = await symbols.evaluateAll(items => {
    const labels = document.querySelector("#map .map-labels");
    return {
      foreground: !!(items[0].compareDocumentPosition(labels) & Node.DOCUMENT_POSITION_FOLLOWING),
      paletteSize: new Set(items.map(n=>n.getAttribute("fill"))).size,
      sameScale: items.every(n=> n.getAttribute("fill") ===
        document.querySelector('#map .geo[data-key="'+n.dataset.regionKey+'"]').getAttribute("fill")),
    };
  });
  expect(palette.foreground).toBe(true);
  expect(palette.paletteSize).toBeGreaterThan(10);
  expect(palette.sameScale).toBe(true);
});

test("clearing an empty election search restores all results and resets scrolling", async({page})=>{
  await page.goto("/explore/?choose-election=1");
  const dialog=page.locator(".election-picker");
  await expect(dialog.locator("output")).toContainText("292");
  const results=dialog.locator(".picker-results");
  await results.evaluate(el=>el.scrollTop=el.scrollHeight);
  await dialog.locator('[name=query]').fill("zzzz");
  await expect(dialog.locator("output")).toContainText("0");
  await expect(results).toContainText(/沒有符合|没有符合/);
  await dialog.locator(".picker-clear").click();
  await expect(dialog.locator("output")).toContainText("292");
  expect(await results.evaluate(el=>el.scrollTop)).toBe(0);
});

test("proportional circle hover, click and group membership follow the same covered centre", async ({page})=>{
  await page.setViewportSize({width:1280,height:720});
  const url="/explore/?e=president&l=town&map-encoding=symbols&detail=0";
  const district=page.locator('.vote-symbol[data-region-key="63000/030"]');
  const position=async()=>{
    await expect(district).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    await expect(page.locator('.map-workspace[data-layout-ready="true"]')).toBeVisible();
    const b=await district.boundingBox();
    return [b.x+b.width/2,b.y+b.height/2];
  };
  await page.goto(url);
  const xy=await position();
  await page.mouse.move(...xy);
  const place=cn ? "大安区" : "大安區";
  await expect(page.locator("#plate-numbers")).toContainText(place);
  await page.mouse.click(...xy);
  await page.mouse.move(0,0);
  await expect(page.locator("#plate-numbers")).toContainText(place);
  await expect(page.locator("#scope-summary")).toContainText("368／368");
  await page.goto(url+"&groups=1");
  await page.mouse.click(...await position());
  await expect(page.locator("#group-results")).toHaveAttribute("data-phase","partial");
  await expect(page.locator('[data-group-region="63000/030"]')).toHaveCount(1);
});
