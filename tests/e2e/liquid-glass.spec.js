import {test,expect} from "@playwright/test";

test.use({channel:"chrome",reducedMotion:"no-preference"});
const map = "/explore/?e=president&l=county";

// A readout only needs a refracting background once it leaves the margin.
async function undock(page,pane) {
  await page.evaluate(()=>document.fonts.ready);
  const grip=pane.locator(".glass-grip");
  await expect(grip).toBeVisible();
  await grip.hover();
  const b=await grip.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+6);
  await page.mouse.down();
  await page.mouse.move(b.x+b.width/2-46,b.y+6,{steps:5});
  await page.mouse.up();
  await expect(pane).toHaveAttribute("data-moved","");
}
test("pointer moves only the hovered glass highlight without moving or rebuilding the lens", async ({page})=>{
  await page.goto(map);
  const pane=page.locator("#atlas-plate");
  await undock(page,pane);
  await expect(pane).toHaveCSS("backdrop-filter",/atlas-lens/);
  await page.evaluate(()=>document.fonts.ready);
  const measure=()=>pane.evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect();
    const style=getComputedStyle(el);
    return {x,y,width,height,filter:style.backdropFilter,light:style.backgroundImage,
      rim:getComputedStyle(el,"::after").backgroundImage,shadow:style.boxShadow};
  });
  const box=await pane.boundingBox();
  await page.mouse.move(box.x+15,box.y+20);
  await expect.poll(()=>pane.evaluate(el=>el.style.getPropertyValue("--azimuth"))).toBe("");
  const {light,rim,shadow,...before}=await measure();
  await page.mouse.move(box.x+box.width-18,box.y+box.height-16,{steps:10});
  await page.waitForTimeout(80);
  const {light:l,rim:r,shadow:s,...after}=await measure();
  expect(after).toEqual(before);
  expect(l).not.toEqual(light);
  expect(r).toEqual(rim);
  expect(s).toEqual(shadow);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect.poll(()=>pane.evaluate(el=>el.style.getPropertyValue("--azimuth"))).toBe("");
  const fixed=await measure();
  await page.mouse.move(box.x+26,box.y+26,{steps:8});
  expect(await measure()).toEqual(fixed);
});

test("glass can be disabled and both ends of the year strip fit at 1280",async ({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto("/");
  await page.locator("#theme-toggle").click();
  await page.locator(".election-lookup").click();
  const picker=page.locator(".election-picker");
  await expect(picker).toHaveCSS("backdrop-filter",/atlas-lens/);
  await picker.locator(".picker-years summary").click();
  await expect(picker.locator(".picker-timeline [data-year]").first()).toBeInViewport({ratio:.99});
  await expect(picker.locator(".picker-timeline [data-year]").last()).toBeInViewport({ratio:.99});
  expect(await picker.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  const client=await page.context().newCDPSession(page);
  await client.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-transparency",value:"reduce"}]});
  await expect(page.locator("[data-optic]")).toHaveCount(0);
  await expect(picker).toHaveCSS("backdrop-filter","none");
  await picker.locator(".picker-close").click();
  await expect(picker).not.toBeVisible();
});

test("the plate bends a test stripe at its rim and leaves the interior undistorted",async ({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(map);
  const pane=page.locator("#atlas-plate");
  await undock(page,pane);
  await expect(pane).toHaveCSS("backdrop-filter",/atlas-lens/);
  await page.evaluate(()=>document.fonts.ready);
  // The first 12 pixels behind the lip are black. A real displacement
  // samples the white band further inside the glass. A blur alone cannot.
  await pane.evaluate(n=>{
    const bg=document.querySelector(".map-workspace");
    const top=n.getBoundingClientRect().top-bg.getBoundingClientRect().top;
    bg.style.setProperty("background","linear-gradient(black "+(top+12)+"px, white 0)","important");
    n.style.setProperty("background","transparent","important");
    n.style.setProperty("box-shadow","none","important");
    for(const child of n.children)child.style.visibility="hidden";
  });
  const sample=async()=>{
    const b=await pane.boundingBox();
    const png=await page.screenshot({clip:{x:Math.round(b.x+b.width/2),y:Math.round(b.y),width:10,height:60}});
    return page.evaluate(async data=>{
      const image=new Image();
      image.src="data:image/png;base64,"+data;
      await image.decode();
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.drawImage(image,0,0);
      return [4,45].map(y=>ctx.getImageData(5,y,1,1).data[0]);
    },png.toString("base64"));
  };
  const [lip,inside]=await sample();
  await pane.evaluate(n=>n.style.setProperty("backdrop-filter","none","important"));
  const [plain,centre]=await sample();
  expect(plain).toBeLessThan(25);
  expect(lip).toBeGreaterThan(200);
  expect(Math.abs(centre-inside)).toBeLessThan(6);
});

test("one lens follows navigation without moving link targets and settles on the current route",async ({page})=>{
  await page.goto(map);
  const rail=page.locator(".atlas-nav");
  const lens=rail.locator(".travelling-lens");
  await expect(lens).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const active=rail.locator("a[aria-current]"), other=rail.locator("a").last();
  const original=await other.boundingBox();
  const centred=async link=>{
    const a=await lens.boundingBox(), b=await link.boundingBox();
    return Math.abs(a.x+a.width/2-b.x-b.width/2)<1;
  };
  await other.hover();
  await expect.poll(()=>centred(other)).toBe(true);
  expect(await other.boundingBox()).toEqual(original);
  await page.mouse.move(4,120);
  await expect.poll(()=>centred(active)).toBe(true);
  await page.emulateMedia({reducedMotion:"reduce"});
  await other.hover();
  await expect.poll(()=>centred(other)).toBe(true);
  expect(await lens.evaluate(el=>el.getAnimations().length)).toBe(0);
});

test("reading panel can be dragged over geography and restored without changing the selected result",async ({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto(map+"&r=10018%2F000");
  const pane=page.locator("#atlas-plate"),grip=pane.locator(".glass-grip");
  await expect(grip).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const before=await pane.boundingBox(), url=page.url();
  const start=await grip.boundingBox(), x=start.x+start.width/2,y=start.y+7;
  await page.mouse.move(x,y);
  const light=()=>pane.evaluate(n=>n.style.getPropertyValue("--light-x"));
  expect(await light()).toBe("");
  await page.mouse.down();
  await page.mouse.move(x-165,y+16,{steps:7});
  expect(await light()).toBe("");
  await page.mouse.move(x-370,y+30,{steps:12});
  await page.mouse.up();
  expect((await pane.boundingBox()).x).toBeCloseTo(before.x-370,0);
  await expect(pane.locator("header strong")).toContainText("新竹市");
  await grip.dblclick();
  expect(await pane.boundingBox()).toEqual(before);
  expect(page.url()).toEqual(url);
  await page.setViewportSize({width:900,height:720});
  await expect(page.locator(".travelling-lens,.glass-grip,[data-optic]")).toHaveCount(0);
});

test("search results use one backdrop and restore the input lens when dismissed", async ({page})=>{
  await page.goto(map+"&r=10018%2F000");
  const wrap=page.locator(".app-header .search-wrap");
  const results=page.locator("#search-results");
  await expect(page.locator(".map-workspace")).not.toHaveCSS("background-image",/radial-gradient/);
  await expect(wrap).toHaveCSS("backdrop-filter",/atlas-lens/);
  await page.locator("#search").fill("新竹");
  await expect(results).toBeVisible();
  await expect(results).toHaveCSS("backdrop-filter",/atlas-lens/);
  await expect(wrap).toHaveCSS("backdrop-filter","none");
  await page.keyboard.press("Escape");
  await expect(results).not.toBeVisible();
  await expect(wrap).toHaveCSS("backdrop-filter",/atlas-lens/);
  await page.locator("#research-summary").click();
  await expect(page.locator(".research-menu-items")).toHaveCSS("backdrop-filter",/atlas-lens/);
});
