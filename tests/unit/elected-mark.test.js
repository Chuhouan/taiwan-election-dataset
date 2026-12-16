import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { candidateMark, electedMark } from "../../src/ui/elected-mark.js";

const read = name => JSON.parse(readFileSync(new URL("../../dist/" + name + ".json", import.meta.url)));
const { president, legislator } = read("data");
const { elections } = read("elections-history");

function markedNames(e, records, r) {
  return r.candidates.filter(c => candidateMark({ state: { e }, records }, r, c) === electedMark).map(c => c.name);
}

test("presidential marks match the independent winner series across all eight rounds and filtered totals", () => {
  for (const { year, candidates } of read("history").elections) {
    const id = year === 2024 ? "president" : "president_" + year;
    const records = year === 2024 ? president : elections[id].records;
    const winner = candidates.find(c => c.elected).name;
    for (const r of Object.values(records)) expect(markedNames(id, records, r)).toEqual([winner]);
    const filtered = { candidates: records["00000/000"].candidates.map(c => ({...c, elected:false})).reverse() };
    expect(markedNames(id, records, filtered)).toEqual([winner]);
  }
});

test("mayoral marks follow the certified county outcome across all available local subdivisions", () => {
  for (const { year, units } of read("history-mayors").elections) {
    const id = "mayor_" + year, records = elections[id].records;
    for (const r of Object.values(records)) {
      const elected = units[r.county]?.candidates?.filter(c => c.elected).map(c => c.name) || [];
      expect(markedNames(id, records, r)).toEqual(elected);
    }
  }
});

test("regional legislators follow the ballot flag, while party vote lists receive no individual mark", () => {
  for (const r of Object.values(legislator)) {
    const district = legislator[r.county + ":" + r.district + "/000"];
    expect(markedNames("legislator", legislator, r)).toEqual([district.candidates.find(c => c.elected).name]);
  }
  for (const [id,{records}] of Object.entries(elections)) {
    if (id.startsWith("partylist_")) {
      for (const r of Object.values(records)) expect(markedNames(id, records, r)).toEqual([]);
    }
  }
});

test("no false winner when the higher-level result is missing or tied", () => {
  const r = president["63000/010"];
  expect(markedNames("mayor_2022", {}, r)).toEqual([]);
  const tied = { candidates: r.candidates.map(c => ({ ...c, elected:false, votes:100 })) };
  expect(markedNames("president_2004", { "00000/000": tied }, r)).toEqual([]);
});
