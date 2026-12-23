import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  assembleChambers,
  chamberFamily,
  chamberLayout,
  hasThreshold,
} from "../../src/data/chambers.js";
import { loadElectionContests } from "../../src/data/election-workbench.js";
import lists from "../../src/data/chamber-lists.json";
const read = (p) => JSON.parse(readFileSync("dist/" + p, "utf8"));
const data = read("election-index.json");
const all = data.filter(chamberFamily);
const terms = new Map();
for (const e of all) {
  const key = chamberFamily(e) + e.date;
  if (!terms.has(key)) terms.set(key, []);
  terms.get(key).push({ e, rows: await loadElectionContests(read, e) });
}
test("independent chambers and election dates, no by-elections, executive races or referendums", () => {
  expect(all.length).toBe(102);
  expect(terms.size).toBe(36);
  expect(
    all.every((e) => e.kind === "改選" && !/省長|縣市長|區長/.test(e.name)),
  ).toBe(true);
  expect(chamberFamily({ kind: "補選", name: "立法委員" })).toBeUndefined();
  expect(() =>
    assembleChambers([all[0], all[1]].map((e) => ({ e, rows: [] }))),
  ).toThrow();
});
test("every roster matches the original election scope and has a collision-free majority aisle", () => {
  const summary = {};
  for (const [key, group] of terms) {
    const chambers = assembleChambers(group, lists);
    const e = group[0].e;
    const family = chamberFamily(e);
    const counter = (summary[family] ??= { maps: 0, dots: 0, named: 0 });
    for (const [area, seats] of chambers) {
      counter.maps++;
      counter.dots += seats.length;
      counter.named += seats.filter((s) => s.name).length;
      expect(seats.length).toBeGreaterThan(1);
      if (family === "council")
        expect(seats.every((s) => s.r.county === area)).toBe(true);
      if (family === "district")
        expect(
          seats.every((s) => s.r.name.replaceAll(" · ", "").startsWith(area)),
        ).toBe(true);
      const show = hasThreshold(e),
        { slots, radius, cut } = chamberLayout(seats.length, show);
      expect(slots.length).toBe(seats.length);
      if (show) {
        expect(slots.filter((s) => s.x < 450).length).toBe(cut);
        expect(slots.every((s) => Math.abs(450 - s.x) > radius + 2)).toBe(true);
      }
      expect(
        slots.every(
          (s, i) =>
            s.y > radius &&
            s.y + radius < 490 &&
            s.x > radius &&
            s.x + radius < 900 &&
            slots
              .slice(i + 1)
              .every((t) => Math.hypot(s.x - t.x, s.y - t.y) > 2 * radius),
        ),
      ).toBe(true);
    }
    if (family === "council" && e.date === "2022-11-26")
      expect(chambers.get("臺北市")).toHaveLength(61);
    if (family === "ly" || family === "na" || family === "province") {
      const n = {
        ly1989: 101,
        ly1992: 161,
        ly1995: 164,
        ly1998: 225,
        ly2001: 225,
        ly2004: 225,
        na1991: 325,
        na1996: 334,
        na2005: 300,
        province1989: 77,
        province1994: 79,
      };
      expect(chambers.get(""), key).toHaveLength(
        n[family + e.date.slice(0, 4)] ?? 113,
      );
    }
  }
  expect(summary).toEqual({
    district: { maps: 24, dots: 200, named: 200 },
    council: { maps: 215, dots: 8776, named: 8776 },
    ly: { maps: 11, dots: 1666, named: 1447 },
    na: { maps: 3, dots: 959, named: 460 },
    province: { maps: 2, dots: 156, named: 156 },
  });
});
test("party totals and named winners agree with the existing parliament data", () => {
  for (const term of read("parliament-history.json").terms) {
    const seats = assembleChambers(terms.get("ly" + term.election), lists).get(
      "",
    );
    expect(seats.filter((s) => s.name)).toHaveLength(113);
    for (const p of term.parties)
      expect(
        seats.filter((s) => s.party === p.party),
        term.year + " " + p.party,
      ).toHaveLength(p.seats);
    if (term.year === 2024) {
      const signature = (s) => [s.party, s.name, s.kind].join("/");
      expect(seats.map(signature).sort()).toEqual(
        read("parliament.json").members.map(signature).sort(),
      );
    }
  }
});
