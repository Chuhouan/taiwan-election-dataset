import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
test.use({channel:'chrome'});
const data = JSON.parse(readFileSync('dist/data.json','utf8')).president;
const ready = async page => {await expect(page.locator('#chart-question')).not.toBeEmpty(); await expect(page.locator('#workspace-load-error')).toBeHidden();};

test('competition bins preserve all districts in each measure including the maximum', async ({page})=>{
  await page.goto('/explore/?l=town&detail=0'); await ready(page);
  await page.locator('.atlas-nav [data-workspace="compare"]').click();
  for(const metric of ['margin','votes','share']){
    await page.selectOption('#ac-field',metric);
    const bins=await page.locator('#ac-hist [data-bin]').evaluateAll(ns=>ns.map(n=>{
      const t=n.getAttribute("aria-label");
      const [lo,hi]=t.replaceAll(",","").match(/[0-9.]+/g).map(Number);
      return {n:Number(n.querySelector("span").textContent),lo,hi,w:n.querySelector("i").getBoundingClientRect().width,t};
    }));
    expect(bins.reduce((n,b)=>n+b.n,0)).toBe(368);
    expect(bins.every(b=>b.hi>b.lo&&b.w>0)).toBe(true);
    expect(bins.some(b=>b.t.includes('50–50'))).toBe(false);
  }
});

test('home result bars follow cursor, then restore the pinned county without moving the camera', async ({page})=>{
  await page.goto('/?l=county'); await expect(page.locator('.home-observation')).toBeVisible();
  const pin=page.locator('#map .county-geometries .geo[data-key="10007/000"]');
  await pin.dispatchEvent('pointermove',{clientX:800,clientY:450});
  await expect(page.locator('.home-results caption')).toContainText('彰化縣');
  await expect(page.locator('.home-observation')).toHaveAttribute('data-state','hover');
  await pin.dispatchEvent('click');
  await expect(page.locator('.home-observation')).toHaveAttribute('data-state','pinned');
  await expect(page.locator('#home-detail-explore')).toContainText('彰化縣');
  const other=page.locator('#map .county-geometries .geo[data-key="10004/000"]');
  await other.dispatchEvent('pointermove',{clientX:800,clientY:450});
  await expect(page.locator('.home-results caption')).toContainText('新竹縣');
  await page.locator('#map').dispatchEvent('pointerleave');
  await expect(page.locator('.home-results caption')).toContainText('彰化縣');
  await expect(page.locator('#zoom-value')).toHaveText('1.0×');
  const rows=await page.locator('.home-results tbody tr').evaluateAll(ns=>ns.map(n=>({text:n.innerText, share:parseFloat(n.querySelector('i').style.getPropertyValue('--share'))})));
  for(const [i,c] of data['00000/000'].candidates.entries()){
    const local=data['10007/000'].candidates.find(x=>x.name===c.name);expect(rows[i].share).toBeCloseTo(local.votes/data['10007/000'].total*100,8);
  }
  await page.locator('#home-observation-reset').click();
  await expect(page.locator('.home-results caption')).toHaveText('全國候選人結果');
});

test('national baseline expands without changing scope or fixed inspection', async ({page})=>{
  await page.goto('/explore/?l=county&r=10004/000&detail=0'); await ready(page);
  await expect(page.locator('#national-baseline')).not.toHaveAttribute('open','');
  const before=await page.locator('#scope-summary').textContent();
  await page.locator('#national-baseline > summary').click();
  await expect(page.locator('#national-scores')).toBeVisible();
  await expect(page.locator('#national-scores')).toContainText('40.05');
  await expect(page.locator('#scope-summary')).toHaveText(before);
  await expect(page.locator('#zoom-value')).toHaveText('1.0×');
});

test('ECDF reads both coordinates, recomputes on candidate change, and keeps equal weights',async({page})=>{
  await page.goto('/explore/?chart=scatter&distribution=ecdf&l=county&r=10004/000&detail=0'); await ready(page);
  const dot=page.locator('.ecdf-dot[data-region-key="10004/000"]');
  await expect(dot).toHaveAttribute('data-cumulative',String(5/22*100));
  await expect(page.locator('#linked-reading')).toContainText('27.42%');
  await expect(page.locator('#linked-reading')).toContainText('22.73%');
  await page.locator('#stats-candidate').selectOption('柯文哲');
  const expected=Object.values(data).filter(r=>r.county!=='00000'&&r.town==='000').filter(r=>r.candidates.find(c=>c.name==='柯文哲').votes/r.total<=data['10004/000'].candidates.find(c=>c.name==='柯文哲').votes/data['10004/000'].total).length/22*100;
  await expect(dot).toHaveAttribute('data-cumulative',String(expected));
  await expect(page.locator('#linked-reading')).toContainText(expected.toFixed(2)+'%');
  await expect(page.locator('#linked-reading')).toContainText('每個地區等權');
});

test('county filter previews the same universe and highlight does not change totals',async({page})=>{
  await page.goto('/explore/?mode=filter&l=county&detail=0'); await ready(page);
  await page.locator('#filter-candidate').selectOption('賴清德'); await page.locator('#filter-share').fill('40');
  const expected=Object.values(data).filter(r=>r.county!=='00000'&&r.town==='000'&&r.candidates.find(c=>c.name==='賴清德').votes/r.total*100>=40);
  await expect(page.locator('#filter-preview')).toContainText(`符合 ${expected.length}／22`);
  await page.locator('#filter-highlight').click();
  await expect(page.locator('#scope-summary')).toContainText('22／22');
  await expect(page.locator('#selection-bar')).toContainText('13,947,506');
  await expect(page.locator('#scope-summary')).toContainText('條件高亮');
  await page.locator('#filter-apply').click();
  await expect(page.locator('#scope-summary')).toContainText(`${expected.length}／22`);
  await expect(page.locator('#selection-bar')).toContainText(expected.reduce((n,r)=>n+r.total,0).toLocaleString('en-US'));
  await page.reload(); await ready(page); await expect(page.locator('#scope-summary')).toContainText(`${expected.length}／22`);
});

test('AB starts with steps, shows one group then complete weighted results, and reports hidden members',async({page})=>{
  await page.goto('/explore/?groups=1&l=county&detail=0'); await ready(page);
  await expect(page.locator('#group-results')).toHaveAttribute('data-phase','empty');
  await expect(page.locator('.group-table')).toBeHidden();
  await expect(page.locator('#group-a')).toBeVisible();
  await page.locator('#map .county-geometries .geo[data-key="10004/000"]').dispatchEvent('click');
  await expect(page.locator('#group-results')).toHaveAttribute('data-phase','partial');
  await expect(page.locator('.group-step-a')).toContainText('340,310');
  await page.locator('#group-b').click();
  await page.locator('#map .county-geometries .geo[data-key="10007/000"]').dispatchEvent('click');
  await expect(page.locator('#group-results')).toHaveAttribute('data-phase','complete');
  await expect(page.locator('.group-table')).toContainText('27.42%');
  await expect(page.locator('#scope-summary')).toContainText('22／22');
  await page.locator('#map .county-geometries .geo[data-key="10004/000"]').dispatchEvent('click');
  await expect(page.locator('#toast')).toContainText('從 A 組移至 B 組');
  await expect(page.locator('.group-step-a')).toContainText('0 地區');
  await expect(page.locator('.group-step-b')).toContainText('2 地區');
  const url=new URL(page.url());url.searchParams.set('f-candidate','賴清德');url.searchParams.set('f-share','40');url.searchParams.set('groups','1');
  await page.goto(url.href);await ready(page);
  await expect(page.locator('.group-step-b')).toContainText('2 個目前被篩選隱藏');
});

test('party and seat-type hover highlight real seats without changing the chamber',async({page})=>{
  await page.goto('/explore/?e=legislator&chart=small&detail=0'); await ready(page);
  await expect(page.locator('.seat-dot')).toHaveCount(113);
  const label = await page.locator('.seat-majority-gate text').boundingBox();
  const canvas = await page.locator('#scatter').boundingBox();
  expect(label.y).toBeGreaterThanOrEqual(canvas.y);
  await page.locator('[data-seat-party="國民黨"]').hover();
  await expect(page.locator('.seat-dot.seat-peer')).toHaveCount(52);
  await expect(page.locator('.seat-hover-reading')).toContainText('52 / 113');
  await page.locator('[data-seat-kind-key="不分區"]').hover();
  await expect(page.locator('.seat-dot.seat-peer')).toHaveCount(34);
  await expect(page.locator('.seat-dot')).toHaveCount(113);
});

for(const width of [1280,1440,1920]) test(`desktop hierarchy, chart controls and axes stay separate ${width}`,async({page})=>{
  await page.setViewportSize({width,height:900}); await page.emulateMedia({reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const chart of ['map','hex','bubble','ternary','small','scatter']){
    await page.goto(`/explore/?chart=${chart}&l=county&detail=0&distribution=ecdf`); await ready(page);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    const bounds=await page.evaluate(()=>{
      const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {y:r.y,b:r.bottom,h:r.height}};
      return {shell:box('.workspace-context'),state:box('.analysis-state'),toolbar:box('.map-toolbar'),heading:box('.workspace-heading'),plot:box('#map-host'),legend:box('#legend'),controls:box('#primary-chart-controls')};
    });
    expect(bounds.heading.y).toBeLessThan(180);
    if (chart==='map') {
      // The map now runs beneath the masthead. Test the visible island
      // against the actual controls rather than the full-bleed sea.
      await expect(page.locator('#atlas-plate')).toBeInViewport();
      await expect.poll(()=>page.evaluate(()=>{
        const tools=document.querySelector('.map-toolbar').getBoundingClientRect();
        const marks=document.querySelectorAll('#map .county-geometries .geo[d]');
        return marks.length===22 && [...marks].every(el=>{
          const r=el.getBoundingClientRect();
          return r.right<=tools.left || tools.right<=r.left || tools.bottom<=r.top || tools.top>=r.bottom;
        });
      })).toBe(true);
    } else expect(bounds.plot.y).toBeGreaterThanOrEqual(bounds.toolbar.b-1);
    if(chart==='scatter')expect(bounds.plot.y).toBeGreaterThanOrEqual(bounds.legend.b-1);
    if(chart==='ternary'){
      await page.locator('[data-ternary-view="full"]').click();
      await expect(page.locator('#ternary-view-count')).toContainText('全部 22');
      const fits=await page.locator('#scatter .ternary-corner').evaluateAll(ns=>ns.every(n=>{const r=n.getBoundingClientRect(),s=n.closest('svg').getBoundingClientRect();return r.y>=s.y&&r.bottom<=s.bottom&&r.x>=s.x&&r.right<=s.right}));expect(fits).toBe(true);
    }
    await page.screenshot({path:`.scratch/redesign-${width}-${chart}.png`});
  }
  expect(errors).toEqual([]);
});


test('night mode keeps chart evidence readable and county history is explicit for a township',async({page})=>{
  await page.goto('/explore/?chart=ternary&l=town&r=10007/050&detail=1');await ready(page);
  await expect(page.locator('#inspection-history')).toHaveText('查看所屬縣市歷史');
  await expect(page.locator('#inspection-history-note')).toContainText('不推估鄉鎮跨年對應');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','night');
  await page.screenshot({path:'.scratch/redesign-night-ternary.png'});
  await page.locator('#inspection-history').click();
  await expect(page.locator('#county-history-dialog')).toBeVisible();
  await expect(page.locator('#county-history-county')).toHaveValue('10007');
  await expect(page.locator('.county-history-pair')).toContainText('2020');
  await page.screenshot({path:'.scratch/redesign-night-history.png'});
});

test('dual workspace keeps a pin through split changes and distinguishes temporary readings',async({page})=>{
  await page.goto('/explore/?chart=ternary&dual=1&split=50&l=county&r=10004/000&detail=0');await ready(page);
  await expect(page.locator('#dual-left-encoding')).toContainText('第一名政黨');
  await expect(page.locator('#dual-right-encoding')).toContainText('越靠近');
  await expect(page.locator('#linked-reading .linked-place')).toHaveText('新竹縣');
  const other=page.locator('#map .county-geometries .geo[data-key="10007/000"]');
  await other.dispatchEvent('pointerover');
  await expect(page.locator('#linked-reading .linked-place')).toHaveText('彰化縣');
  await expect(page.locator('#linked-reading .linked-votes')).toContainText('固定：新竹縣（移開還原）');
  await other.dispatchEvent('pointerout');
  await expect(page.locator('#linked-reading .linked-place')).toHaveText('新竹縣');
  for(const split of ['60','40','50']){
    await page.locator('#dual-split').selectOption(split);
    await expect(page.locator('#linked-reading .linked-place')).toHaveText('新竹縣');
    await expect(page.locator('#zoom-value')).toHaveText('1.0×');
  }
  await page.screenshot({path:'.scratch/redesign-dual-final.png'});
});
