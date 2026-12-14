import {test, expect} from "@playwright/test";

test.use({channel:"chrome",reducedMotion:"no-preference"});

for (const width of [1280,1440]) {
  test("each presidential cover follows a mouse, releases and respects reduced motion at "+width, async ({page})=>{
    test.setTimeout(60000);
    const height=width*5/8;
    await page.setViewportSize({width,height});
    await page.goto("/");
    await expect(page.locator(".atlas-nav")).toBeVisible();
    const eyes=page.locator(".cover-eye");
    const direction=async (x,y,axis,sign)=>{
      await page.mouse.move(x,y);
      await expect.poll(()=>eyes.evaluateAll((masks,{axis,sign})=>{
        return masks.length===2 && masks.every(mask=>{
          const outer=getComputedStyle(mask);
          const inner=getComputedStyle(mask.firstChild);
          const motion=new DOMMatrix(outer.transform).multiply(new DOMMatrix(inner.transform));
          return outer.maskImage!=="none" && Number(outer.opacity)>.9 &&
            inner.backgroundImage===getComputedStyle(mask.parentElement,"::before").backgroundImage &&
            sign*motion[axis]>.32 && Math.abs(motion.e)<5 && Math.abs(motion.f)<3;
        });
      },{axis,sign}),{intervals:[70,100,150]}).toBe(true);
      const endpoints=await page.locator(".cover-gaze-rays line").evaluateAll(lines=>lines.map(line=>{
        const box=line.ownerSVGElement.getBoundingClientRect();
        return [line.x2.baseVal.value+box.left,line.y2.baseVal.value+box.top];
      }));
      expect(endpoints).toEqual([[x,y],[x,y]]);
    };
    for(const [year,photo] of [[1996,"lee"],[2000,"chen"],[2004,"chen"],[2008,"ma"],[2012,"ma"],[2016,"tsai"],[2020,"tsai"],[2024,"lai"]]){
      await page.selectOption("#election",year===2024?"president":"president_"+year);
      await expect(eyes).toHaveCount(0);
      await expect(page.locator("#result-cover")).toHaveAttribute("data-photo",photo);
      await direction(40,height*.43,"e",-1);
      await direction(width-60,height*.43,"e",1);
      await direction(width*.3,95,"f",-1);
      await direction(width*.3,height-30,"f",1);
      if(year===2024){
        const lines=page.locator(".cover-gaze-rays line");
        const positions=await lines.evaluateAll(rays=>rays.map(ray=>{
          const box=ray.ownerSVGElement.getBoundingClientRect();
          return [ray.x1.baseVal.value+box.left,ray.y1.baseVal.value+box.top];
        }));
        await page.mouse.move(...[0,1].map(i=>(positions[0][i]+positions[1][i])/2));
        await expect.poll(()=>eyes.evaluateAll(masks=>masks.map(mask=>{
          const rotation=new DOMMatrix(getComputedStyle(mask).transform);
          return Math.sign(rotation.multiply(new DOMMatrix(getComputedStyle(mask.firstChild).transform)).e);
        }))).toEqual([1,-1]);
      }
      await page.mouse.move(350,30);
      await expect(eyes).toHaveCount(0);
      await expect(page.locator(".cover-gaze-rays")).toHaveCount(0);
      await direction(40,height*.43,"e",-1);
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.mouse.move(123,222);
    await expect(eyes).toHaveCount(0);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.locator("#result-cover").dispatchEvent("pointermove",{pointerType:"touch",clientX:280,clientY:140});
    await expect(eyes).toHaveCount(0);
    await direction(66,308,"e",-1);
    await page.locator(".cover-enter").click();
    await expect(page.locator("#scope-summary")).toContainText("22／22");
    await expect(eyes).toHaveCount(0);
  });
}
