import { expect,test } from "@playwright/test";
import {readFile} from "node:fs/promises";

test.use({channel:"chrome",reducedMotion:"reduce"});
test.skip(process.env.ATLAS_PREVIEW_PORT!=="4174","Requires the separate mainland preview");

test("covers, history and analysis use edition wording with unchanged routes",async ({page})=>{
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang","zh-Hans");
  await expect(page.locator("#cover-election")).toHaveText("2024年台湾地区领导人选举");
  await expect(page.locator(".cover-legend strong")).toHaveText("各县市得票领先政党");
  await expect(page.locator(".cover-map text").first()).toHaveText("連江縣");
  await expect(page.locator(".cover-results h2")).toContainText("13,947,506");
  await page.selectOption("#election","president_2000");
  await expect(page.locator("#cover-election")).toHaveText("2000年台湾地区领导人选举");
  await page.click("#language-toggle");
  await expect(page.locator("#cover-election")).toHaveText("2000年臺灣地區領導人選舉");
  await expect(page.locator("#election")).toHaveValue("president_2000");
  await page.click("#language-toggle");
  await page.locator(".cover-enter").click();
  await expect(page).toHaveURL(/e=president_2000/);
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await page.goto("/explore/?e=legislator");
  await expect(page.locator("#election option:checked")).toContainText("台湾地区民意代表选举");
  await page.goto("/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024");
  await expect(page.locator("#county-history-title")).toHaveText("县市历史分析");
  await expect(page.locator(".county-history-pair")).toContainText("个百分点");
  await page.locator("#county-history-dialog [data-history-workspace=archive]").click();
  await expect(page.locator("#archive-dialog")).toBeVisible();
  await page.locator("#archive-year").selectOption("2024");
  await page.locator("#archive-category").selectOption("中央");
  const office=page.locator("#archive-office");
  await expect(office.locator('option[value="總統副總統"]')).toHaveText("台湾地区领导人选举");
  await office.selectOption("總統副總統");
  await expect(office).toHaveValue("總統副總統");
  await page.goto("/about/");
  await expect(page.locator(".reference-origin")).toContainText("台湾地区选举事务机构");
});

test("CSV and SVG exports use edition labels and preserve evidence",async ({page})=>{
  await page.goto("/#e=president&m=winner&l=county");
  await expect(page.locator("#scope-summary")).toContainText("22／22");
  await page.locator("#download").click();
  await page.locator('#csv-form input[value="range"]').check();
  const csvEvent=page.waitForEvent("download");
  await page.locator("#csv-confirm").click();
  const csv=await csvEvent;
  const lines=(await readFile(await csv.path(),"utf8")).split("\r\n");
  expect(lines).toHaveLength(67);
  expect(lines[0]).toContain("候选人");
  expect(lines[0]).toContain("source_version");
  expect(lines[1]).toContain("賴清德");
  const svgEvent=page.waitForEvent("download");
  await page.locator("#image-export").selectOption("svg");
  const svg=await readFile(await (await svgEvent).path(),"utf8");
  expect(svg).toContain("台湾地区领导人选举");
  expect(svg).toContain("<metadata");
  expect(svg).toContain("<path");
});
