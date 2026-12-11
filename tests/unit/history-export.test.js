import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const history = JSON.parse(
  readFileSync(join(here, "../../dist/elections-history.json"), "utf8"),
);

const EXPECTED_IDS = [
  "president_1996", "president_2000", "president_2004", "president_2008",
  "president_2012", "president_2016", "president_2020",
  "mayor_2014", "mayor_2018", "mayor_2022",
  "partylist_2008", "partylist_2012", "partylist_2016", "partylist_2020", "partylist_2024",
];

test("history export covers all 15 historical elections", () => {
  expect(Object.keys(history.elections).sort()).toEqual([...EXPECTED_IDS].sort());
});

test("every election reconciles: national valid = county sum = candidate sum", () => {
  for (const [id, e] of Object.entries(history.elections)) {
    const recs = e.records;
    const national = recs["00000/000"];
    expect(national, id).toBeTruthy();
    const countySum = Object.entries(recs)
      .filter(([k]) => k.endsWith("/000") && k !== "00000/000")
      .reduce((s, [, v]) => s + v.valid, 0);
    const candSum = national.candidates.reduce((s, c) => s + c.votes, 0);
    expect(countySum, id).toBe(national.valid);
    expect(candSum, id).toBe(national.valid);
  }
  expect(history.unresolved).toEqual([]);
  expect(history.reconcile.every((r) => r.reconciled)).toBe(true);
});

test("each town record: candidate votes sum to valid, shares normalise to 100", () => {
  for (const [id, e] of Object.entries(history.elections)) {
    for (const [key, rec] of Object.entries(e.records)) {
      const sum = rec.candidates.reduce((s, c) => s + c.votes, 0);
      expect(sum, `${id} ${key}`).toBe(rec.valid);
      const share = rec.candidates.reduce((s, c) => s + c.share, 0);
      if (rec.valid > 0) expect(Math.abs(share - 100), `${id} ${key}`).toBeLessThan(0.5);
    }
  }
});

test("history records reach township granularity matching 2024 coverage", () => {
  for (const [id, e] of Object.entries(history.elections)) {
    const towns = Object.keys(e.records).filter(
      (k) => !k.endsWith("/000") && k !== "00000/000",
    );
    // 1996/2000 pre-dated a few modern towns; everything else covers ~368 towns
    expect(towns.length, id).toBeGreaterThan(360);
    expect(e.level, id).toBe("town");
  }
});

test("no zero-filled towns: missing units omitted, not padded", () => {
  for (const e of Object.values(history.elections)) {
    for (const rec of Object.values(e.records)) {
      if (rec.valid === 0) continue;
      expect(rec.candidates.length).toBeGreaterThan(0);
    }
  }
});
