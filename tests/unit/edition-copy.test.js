import {expect,test} from "vitest";
import {mainlandCopy} from "../../src/ui/edition-copy.js";
import {mainlandPage} from "../../scripts/mainland-page.mjs";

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
  expect(html).toContain('<text>連江縣</text><path d="M0 0h20">');
  expect(html).toContain('<p translate="no">總統選舉</p>');
});
