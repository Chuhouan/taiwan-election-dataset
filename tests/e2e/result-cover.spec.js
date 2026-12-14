import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";

test.use({channel:"chrome", reducedMotion:"reduce"});
const series = key => JSON.parse(readFileSync("dist/"+key+".json","utf8")).elections;
const capture = async (page, label) => {
  if (!process.env.ATLAS_CAPTURE) return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:".scratch/hero-final-"+label+".png"});
};

for (const [width,height] of [[1280,800],[1440,900]]) {
  test("desktop cover is complete without motion at "+width, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.goto("/");
    await expect(page.locator(".home-choice").first()).toBeVisible();
    for (const selector of [".cover-name",".cover-enter",".cover-scale",".cover-legend",".cover-person",".cover-map"]) {
      await expect(page.locator(selector)).toBeInViewport({ratio:.99});
    }
    await expect(page.locator(".cover-map a:has(.cover-isles)")).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    expect(await page.locator("#result-cover").evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.animationName?.startsWith("cover-")))).toBe(false);
    await capture(page,width);
    if (width===1280) {
      await page.locator(".cover-enter").click();
      await expect(page.locator("#scope-summary")).toContainText("22／22");
    } else {
      await page.locator('[data-place="10007"]').click();
      await expect(page.locator("#detail-title")).toHaveText("彰化縣");
      await expect(page.locator("#scope-summary")).toContainText("22／22");
      await expect(page.locator("#zoom-value")).toHaveText("1.0×");
    }
  });
}

test("all cover rounds use national winners and independent county winners",async ({page})=>{
  const county = series("history-counties");
  const colors = {"中國國民黨":"#2758b5","民主進步黨":"#16804f","連署":"#81613d"};
  await page.goto("/");
  await expect(page.locator(".home-choice").first()).toBeVisible();
  for(const round of series("history")) {
    const id = round.year === 2024 ? "president" : "president_"+round.year;
    await page.selectOption("#election",id);
    const first = round.candidates.find(c=>c.elected);
    await expect(page.locator(".cover-name strong")).toHaveText(first.name);
    await expect(page.locator(".cover-rate span")).toHaveText((100*first.votes/round.validVotes).toFixed(2));
    await expect(page.locator("#result-cover")).toHaveAttribute("data-photo",({賴清德:"lai",馬英九:"ma"})[first.name] || "");
    const rows = county.find(e=>e.year===round.year).units;
    const actual = await page.locator(".cover-map a").evaluateAll(links=>Object.fromEntries(links.map(a=>[a.dataset.place,[a.getAttribute("fill"),a.getAttribute("aria-label")]])));
    expect(Object.keys(actual)).toHaveLength(22);
    for (const [code,r] of Object.entries(rows)) {
      const leader = r.candidates.reduce((a,b)=>a.votes>b.votes?a:b);
      expect(actual[code]).toEqual([colors[leader.party], r.name+" · "+leader.name+" "+(100*leader.votes/r.validVotes).toFixed(2)+"%"]);
    }
    if (id!=="president") {
      await expect(page.locator(".cover-totals caption")).toContainText(String(round.year));
      await expect(page.locator(".analysis-layout")).not.toBeVisible();
    }
  }
  await page.selectOption("#election","president_2012");
  await capture(page,"blue");
  await page.locator(".cover-enter").click();
  await expect(page.locator("#election")).toHaveValue("president_2012");
  await expect(page.locator("#scope-summary")).toContainText("22／22");
});

test("first arrival plays once in layer order and never locks links", async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.addInitScript(()=>{
    window.layers=[];
    document.addEventListener("animationstart",ev=>{
      if (ev.animationName.startsWith("cover-")) {
        const link = document.querySelector(".cover-enter");
        const r = link.getBoundingClientRect();
        window.layers.push([ev.animationName,link.contains(document.elementFromPoint(r.x+8,r.y+8))]);
      }
    });
  });
  await page.goto("/");
  await expect.poll(()=>page.evaluate(()=>window.layers)).toEqual([["cover-office",true],["cover-sitter",true],["cover-data",true],["cover-data",true]]);
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-cover-enter","1");
  expect(await page.evaluate(()=>window.layers)).toEqual([]);
});

test("missing photos and scripts leave a usable national result and real links",async ({browser,baseURL})=>{
  const page = await browser.newPage({javaScriptEnabled:false});
  await page.route("**/cover/*",r=>r.abort());
  await page.goto(baseURL);
  await expect(page.locator(".cover-name strong")).toHaveText("賴清德");
  await expect(page.locator(".cover-map a")).toHaveCount(22);
  await expect(page.locator(".cover-enter")).toBeInViewport();
  await page.locator(".cover-enter").click();
  await expect(page).toHaveURL(/explore\/\?l=county/);
  await page.close();
});
