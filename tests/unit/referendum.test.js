import { describe, expect, it } from "vitest";
import ballots from "../../public/referendum.json";

const general = ballots.filter((row) => row.kind === "general");
const load = (number) => general.find((d) => d.number === number);
const keys = ["yes", "no", "invalid", "eligible"];
function totals(rows) {
  return Object.fromEntries(
    keys.map((key) => [key, rows.reduce((n, value) => n + value[key], 0)]),
  );
}

describe("public referendum series", () => {
  it("distinguishes proposal number, jurisdiction and type, with 16 batches from original CSV", () => {
    expect(ballots).toHaveLength(29);
    expect(general.map((d) => d.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 22 }, (_, i) => i + 1),
    );
    expect(ballots.filter((r) => r.kind === "local")).toHaveLength(6);
    expect(ballots.filter((r) => r.source)).toHaveLength(16);
    for (const item of ballots) {
      expect(item.report).toMatch(/^https:\/\/web\.cec\.gov\.tw\/api\/file\//);
      if (!item.source) continue;
      expect(Object.keys(item.sha256)).toEqual([
        "rfarea.csv",
        "rfprof.csv",
        "rftckt.csv",
      ]);
      for (const hash of Object.values(item.sha256))
        expect(hash).toMatch(/^[a-f0-9]{64}$/);
      if (item.kind === "local") {
        expect(item.area).toBe("新竹市");
        expect(item.regions).toHaveLength(3);
      } else {
        expect(item.regions.flatMap((r) => r.children)).toHaveLength(368);
      }
    }
  });

  it("retains historical county units, validates all rollups and does not impute missing votes", () => {
    expect(load(1).regions.map((r) => r.name)).toContain("臺北縣");
    expect(load(7).regions.map((r) => r.name)).toContain("新北市");
    for (const d of ballots) {
      if (d.kind === "general")
        expect(d.regions).toHaveLength(d.number < 7 ? 25 : 22);
      if (!d.regions.length) {
        expect(d.kind).toBe("local");
        expect(d.total.invalid).toBeNull();
        expect(d.total.turnout).toBeGreaterThan(0);
        continue;
      }
      expect(totals(d.regions)).toEqual(d.total);
      for (const row of d.regions)
        if (row.children) expect(row).toMatchObject(totals(row.children));
    }
  });

  it("does not substitute a majority of valid ballots for the certified result", () => {
    for (const d of general) {
      const { yes, no, invalid, eligible } = d.total;
      expect(d.passed).toBe(
        yes > no &&
          (d.number < 7
            ? (yes + no + invalid) * 2 >= eligible
            : yes * 4 >= eligible),
      );
    }
    expect(load(17).total).toEqual({
      yes: 3804689,
      no: 4262517,
      invalid: 78494,
      eligible: 19825468,
    });
    expect(load(21).passed).toBe(false);
    expect(load(22).passed).toBe(true);
    const amendment = ballots.find((d) => d.kind === "amendment");
    expect(amendment.total.yes).toBeGreaterThan(amendment.total.no);
    expect(amendment.passed).toBe(false);
  });
});
