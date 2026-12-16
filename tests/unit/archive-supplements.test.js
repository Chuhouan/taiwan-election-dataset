import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

const read = (file) =>
  readFileSync(new URL("../../dist/" + file, import.meta.url));
const { entries } = JSON.parse(read("archive-catalog.json"));
const added = entries.filter((r) => r.sourceFormat === "cand-prof-v1");
const contests = added.map(
  (r) => JSON.parse(read("archive/" + r.id + ".json")).contests[0],
);

describe("by-elections and the 2022 Chiayi rerun", () => {
  it("keeps by-elections separate from each regular election", () => {
    expect(added).toHaveLength(24);
    expect(added.filter((r) => r.category === "中央")).toHaveLength(9);
    expect(
      added.filter((r) => r.category === "地方" && r.title.includes("補選")),
    ).toHaveLength(14);
    expect(new Set(entries.map((r) => r.id)).size).toBe(entries.length);
    expect(contests.reduce((n, c) => n + c.stations, 0)).toBe(2593);
    expect(contests.flatMap((c) => c.candidates)).toHaveLength(96);
    for (const r of added) {
      const buf = read("archive/" + r.id + ".json");
      expect(createHash("sha256").update(buf).digest("hex")).toBe(r.dataSHA256);
      const data = JSON.parse(buf);
      expect(data.contests).toHaveLength(1);
      expect(data.sources).toEqual(r.sources);
      for (const file of ["cand", "prof"])
        expect(r.sources[0].sha256[file]).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("reconciles valid ballots and preserves blank source flags separate from certified winners", () => {
    for (const c of contests) {
      expect(c.validVotes + c.invalidVotes).toBe(c.cast);
      expect(c.turnout).toBeCloseTo((100 * c.cast) / c.eligible, 9);
      expect(c.candidates.reduce((n, row) => n + row.votes, 0)).toBe(
        c.validVotes,
      );
      for (const row of c.candidates) {
        expect(row.share).toBeCloseTo((100 * row.votes) / c.validVotes, 9);
        expect(row.electedFlag).toBe("");
      }
      expect(c.officialResult.source).toMatch(/^https:\/\/web\.cec\.gov\.tw\//);
      expect(c.officialResult.elected_names).toEqual([c.candidates[0].name]);
    }
    for (const [name, valid, winner, votes] of [
      ["嘉義市", 93813, "黃敏惠", 59874],
      ["臺東縣 · 蘭嶼鄉", 1557, "吳清美", 623],
    ]) {
      const c = contests.find((r) => r.name === name);
      expect(c.validVotes).toBe(valid);
      expect(c.candidates[0]).toMatchObject({ name: winner, votes });
    }
  });
});
