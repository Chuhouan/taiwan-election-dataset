import { test, expect } from "vitest";
import { existsSync } from "node:fs";
import { gapBand, artColor, available } from "../../src/geography/finishes.js";
import { seatLayout } from "../../src/charts/seat-layout.js";
import links from "../../src/data/portrait-links.json";

test("percentage point bands include ties and preserve missing results", () => {
  expect([0,2.99,3,7.99,8,14.99,15,100].map(gapBand)).toEqual([0,0,1,1,2,2,3,3]);
  const ctx={fill:()=>"absent",mapEncoding:"margin",marginOf:()=>null};
  expect(artColor(ctx,{total:0})).toBe("absent");
  expect(artColor(ctx,{total:5})).toBe("url(#map-missing)");
});

test("density requires township votes for a presidential contest", () => {
  const ctx={state:{e:"president"},atlasDesktop:{matches:true},isLeg:()=>false,
    catalogElection:()=>null, towns:[{}],geoKey:()=>"town",records:{}};
  expect(available(ctx,"dots")).toBe(false);
  ctx.records.town={total:3};
  expect(available(ctx,"dots")).toBe(true);
  ctx.state.e="partylist_2024";
  expect(available(ctx,"dots")).toBe(false);
});

test("a full chamber leaves a majority aisle after seat 57", () => {
  const {slots,cx,radius}=seatLayout(1100,610,50,[15,19,23,26,30]);
  expect(slots.filter(s=>s.x<cx)).toHaveLength(57);
  expect(slots.every(s=>Math.abs(s.x-cx)>.06*radius)).toBe(true);
});

test("cross-election portraits point to local assets and never refer to ballot choices", () => {
  const src=links["catalog-2026-T2"]["劉彥伶"];
  expect(src).toBeTruthy();
  expect(links["catalog-72976331a1ea6b85cfb1ed3380ae5f35"]["劉彥伶"]).toBe(src);
  const files=new Set();
  for(const group of Object.values(links)){
    expect(Object.keys(group).some(k=>["同意","不同意","贊成","反對"].includes(k))).toBe(false);
    Object.values(group).forEach(f=>files.add(f));
  }
  expect([...files].filter(f=>!existsSync("public/"+f))).toEqual([]);
});

test("two people with the same name on one ballot keep separate identities",()=>{
  const ballot=links["catalog-be404784efb488c1004009663c892e18"];
  expect(ballot["許淑華"]).toBeUndefined();
  expect(ballot["許淑華|國民黨"]).toBe(links["catalog-mayors-2026"]["許淑華"]);
  expect(ballot["許淑華|民進黨"]).toBeTruthy();
  expect(ballot["許淑華|民進黨"]).not.toBe(ballot["許淑華|國民黨"]);
});

test("the combined mayoral ballot includes the delayed Chiayi poll",()=>{
  const rerun=links["catalog-1275d73551f2c0caf202e803b1766057"];
  expect(Object.keys(rerun)).toHaveLength(5);
  expect(links["catalog-mayors-2022"]).toMatchObject(rerun);
  expect(links.mayor_2022).toMatchObject(rerun);
});
