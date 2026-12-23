import {expect,test} from "vitest";
import {mainlandCopy} from "../../src/ui/edition-copy.js";
import {mainlandPage} from "../../scripts/mainland-page.mjs";
import {evidenceKey,evidenceSearchKey} from "../../src/ui/evidence.js";

test("short chart captions, historical seats and compound labels use one vocabulary",()=>{
  expect(mainlandCopy("全國 · 5,586,019 票")).toBe("全台 · 5,586,019 票");
  expect(mainlandCopy("虛線為全國")).toBe("虛線為全台");
  expect(mainlandCopy("與全國對照 · 達全國一半票源")).toBe("與全台對照 · 達全台一半票源");
  expect(mainlandCopy("第7–11屆立委 · 立委席次組成與跨屆對照")).toBe("第7–11屆民意代表 · 民意代表席位組成與跨屆對照");
  expect(mainlandCopy("切換總統與立法委員選舉")).toBe("切換台灣地區領導人和民意代表選舉");
  expect(mainlandCopy("總統府 · 立法委員（區域）補選")).toBe("台灣地區領導人辦公機構 · 民意代表（區域）補選");
  expect(mainlandCopy("2024-01-13 · 中央")).toBe("2024-01-13 · 全台");
  expect(mainlandCopy("全國代表大會 · 中央里 · 國會政黨聯盟 · 《總統府公報》")).toBe("全國代表大會 · 中央里 · 國會政黨聯盟 · 《總統府公報》");
});

test("edition translates menu groups, instructions and assistive descriptions, retaining IDs",()=>{
  const html=mainlandPage('<html lang="zh-Hant"><body><select><optgroup label="歷屆總統"><option value="中央">中央</option></optgroup></select><button aria-valuetext="進階設定" title="點選匯出">複製連結</button></body></html>');
  expect(html).toContain('label="历届台湾地区领导人选举"');
  expect(html).toContain('<option value="中央">全台</option>');
  expect(html).toContain('aria-valuetext="高级设置" title="点击导出">复制链接');
});

test("evidence lookup opens the active year and office and indexes original and local titles",()=>{
  expect(evidenceKey("president_2000")).toBe("president:2000");
  expect(evidenceKey("president")).toBe("president:2024");
  expect(evidenceKey("mayor_2022")).toBe("mayor:2022");
  expect(evidenceKey("legislator")).toBe("legislator:2024");
  expect(evidenceKey("partylist_2012")).toBe("legislator-list:2012");
  const item={dataset_id:"id",election_id:"2024:立法委員（區域）",asset:"election.json"};
  const key=evidenceSearchKey(item,mainlandCopy);
  expect(key).toContain("立法委員");
  expect(key).toContain("民意代表");
  expect(evidenceSearchKey({...item,election_id:"president:2024"},mainlandCopy)).toContain("領導人選舉");
});

test("election titles and scoped totals use the separate edition terminology",()=>{
  expect(mainlandCopy("2024 · 第16任總統選舉")).toBe("2024年台灣地區領導人選舉");
  expect(mainlandCopy("2024 · 立法委員選舉")).toBe("2024年台灣地區民意代表選舉");
  expect(mainlandCopy("全國得票率 · 立法院席次")).toBe("全台得票率 · 台灣地區立法機構席位");
  expect(mainlandCopy("民國 112 年 · 1120928圖資")).toBe("2023年 · 2023-09-28 圖資");
  const preserved = "全國代表大會 · 黃宏成台灣阿成世界偉人財神總統 · 民國黨";
  expect(mainlandCopy(preserved)).toBe(preserved);
});

test("static page localizes visible copy without changing routes, raw data or map labels",()=>{
  const html = mainlandPage(`<!doctype html><html lang="zh-Hant">
    <title>2024 總統選舉</title><meta name="description" content="全國得票率">
    <body><a href="/explore/?e=president&amp;l=county" title="歷屆總統">全國結果</a>
    <select><option>總統副總統</option></select><script type="application/json">{"title":"總統選舉"}</script>
    <svg class="cover-map"><text>連江縣</text><path d="M0 0h20"></path></svg><p translate="no">總統選舉</p></body></html>`);
  expect(html).toContain('lang="zh-Hans"');
  expect(html).toContain('<title>2024年台湾地区领导人选举</title>');
  expect(html).toContain('content="全台得票率"');
  expect(html).toContain('href="/explore/?e=president&amp;l=county"');
  expect(html).toContain('<option value="總統副總統">台湾地区领导人选举</option>');
  expect(html).toContain('{"title":"總統選舉"}');
  expect(html).toContain('<text>连江县</text><path d="M0 0h20">');
  expect(html).toContain('<p translate="no">總統選舉</p>');
});
