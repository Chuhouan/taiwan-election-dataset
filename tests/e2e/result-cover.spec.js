import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";

test.use({channel:"chrome", reducedMotion:"reduce"});
const series = key => JSON.parse(readFileSync("dist/"+key+".json","utf8")).elections;
const capture = async (page, label) => {
  if (!process.env.ATLAS_CAPTURE) return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:".scratch/single-screen-"+label+".png"});
};

for (const [width,height] of [[1280,800],[1440,900]]) {
  test("desktop cover is complete without motion at "+width, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.goto("/");
    await expect(page.locator(".cover-results li")).toHaveCount(3);
    await page.locator(".cover-results img").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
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
  await expect(page.locator(".cover-results")).toBeVisible();
  for(const round of series("history")) {
    const id = round.year === 2024 ? "president" : "president_"+round.year;
    await page.selectOption("#election",id);
    const first = round.candidates.find(c=>c.elected);
    await expect(page.locator(".cover-name strong")).toHaveText(first.name);
    await expect(page.locator(".cover-rate span")).toHaveText((100*first.votes/round.validVotes).toFixed(2));
    const photo=({李登輝:"lee",陳水扁:"chen",蔡英文:"tsai",賴清德:"lai",馬英九:"ma"})[first.name];
    await expect(page.locator("#result-cover")).toHaveAttribute("data-photo",photo);
    const image=await page.locator(".cover-person").evaluate(async el=>{
      const img=new Image();
      img.src=getComputedStyle(el,"::before").backgroundImage.split('"')[1];
      await img.decode();
      return img.src;
    });
    expect(image.endsWith("/cover/"+photo+".webp")).toBe(true);
    const results=page.locator(".cover-results");
    await expect(results.locator("h2")).toContainText(round.validVotes.toLocaleString("en-US"));
    await expect(results.locator("li")).toHaveCount(round.candidates.length);
    const readings=await results.locator("li").evaluateAll(async rows=>Promise.all(rows.map(async el=>{
      await Promise.all([...el.querySelectorAll("img")].map(i=>i.decode()));
      return [el.querySelector("strong").textContent,el.querySelector("b").textContent,el.querySelector(".cover-votes small").textContent,el.style.getPropertyValue("--vote-share"),el.querySelectorAll("img").length];
    })));
    expect(readings).toEqual(round.candidates.map(c=>[c.name,(100*c.votes/round.validVotes).toFixed(2)+"%",c.votes.toLocaleString("en-US"),100*c.votes/round.validVotes+"%",2]));
    await capture(page,round.year);
    if(round.year===2000){
      await expect(page.locator(".cover-legend")).toContainText("宋楚瑜 14");
      await expect(page.locator(".cover-legend")).not.toContainText("連署");
      await expect(page.locator(".cover-legend")).toContainText("許信良 0");
    }
    const rows = county.find(e=>e.year===round.year).units;
    const actual = await page.locator(".cover-map a").evaluateAll(links=>Object.fromEntries(links.map(a=>[a.dataset.place,[a.getAttribute("fill"),a.getAttribute("aria-label")]])));
    expect(Object.keys(actual)).toHaveLength(22);
    for (const [code,r] of Object.entries(rows)) {
      const leader = r.candidates.reduce((a,b)=>a.votes>b.votes?a:b);
      expect(actual[code]).toEqual([colors[leader.party], r.name+" · "+leader.name+" "+(100*leader.votes/r.validVotes).toFixed(2)+"%"]);
    }
    await expect(page.locator(".analysis-layout")).not.toBeVisible();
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
  await expect.poll(()=>page.evaluate(()=>window.layers)).toEqual([["cover-office",true],["cover-sitter",true],["cover-data",true],["cover-data",true],["cover-data",true]]);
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

test("pointer depth, return, reduced motion and map hits",async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  await expect(page.locator(".atlas-nav")).toBeVisible();
  await page.waitForTimeout(950);
  const positions=()=>page.evaluate(()=>[".cover-building",".cover-person",".cover-map",".cover-type",".cover-results"].map(selector=>document.querySelector(selector).getBoundingClientRect().x));
  const initial=await positions();
  await page.mouse.move(60,300,{steps:8});
  await page.waitForTimeout(780);
  const left=await positions();
  await page.mouse.move(1390,620,{steps:15});
  await page.waitForTimeout(780);
  const right=await positions();
  const dx=right.map((v,i)=>Math.round(v-left[i]));
  console.log("layer displacement in pixels",dx);
  expect(dx[0]).toBeLessThan(-20);
  expect(dx[1]).toBeGreaterThan(30);
  expect(dx[2]).toBe(0);
  expect(dx.slice(3)).toEqual([0,0]);
  await page.mouse.move(820,30);
  await expect.poll(positions).toEqual(initial);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.mouse.move(125,340);
  await page.waitForTimeout(230);
  expect(await positions()).toEqual(initial);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.locator('[data-place="09007"] text').click();
  await expect(page.locator("#detail-title")).toHaveText("連江縣");
});

test("cover does not scroll or hide controls on shorter screens",async({page})=>{
  await page.goto("/");
  await expect(page.locator(".atlas-nav")).toBeVisible();
  for(const [width,height] of [[1024,600],[1280,540],[1366,650],[1440,720],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    for(const e of ["president","president_2000"]){
      await page.selectOption("#election",e);
      await page.mouse.move(20,190);
      await page.mouse.wheel(0,850);
      const state=await page.evaluate(()=>{
        const html=document.documentElement;
        const visible=[".cover-enter",".cover-credit summary",".cover-results",".cover-legend",".cover-scale",".cover-name"].every(sel=>{
          const r=document.querySelector(sel).getBoundingClientRect();
          return r.width && r.left>=0 && r.top>=0 && r.bottom<=innerHeight && r.right<=innerWidth;
        });
        return [scrollY,html.scrollHeight,html.scrollWidth,visible];
      });
      expect(state).toEqual([0,height,width,true]);
      if(width===1280) await capture(page,"short-"+e);
    }
  }
});
