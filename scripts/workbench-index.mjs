import { readFile, writeFile } from "node:fs/promises";
import { placeName } from "../src/data/election-workbench.js";

export async function writeElectionIndex(directory) {
  const json = async file => JSON.parse(await readFile(directory + "/" + file, "utf8"));
  const [register, catalog, ballots, aggregates] = await Promise.all([
    json("register/index.json"), json("archive-catalog.json"), json("referendum.json"), json("workbench-county-returns.json"),
  ]);
  const originalIds = new Set(catalog.entries.map(entry => entry.id));
  const places = /[臺台]北[市縣]|新北市|基隆市|宜蘭縣|桃園[市縣]|新竹[市縣]|苗栗縣|[臺台]中[市縣]|彰化縣|南投縣|雲林縣|嘉義[市縣]|[臺台]南[市縣]|高雄[市縣]|屏東縣|花蓮縣|[臺台]東縣|澎湖縣|金門縣|連江縣/g;
  const knownBallots = new Map(ballots.map(b => [
    b.kind === "local" ? `local-${b.date.slice(0, 4)}-${b.area}-${b.number}` : `${b.kind}-${b.number}`, b,
  ]));
  const byId = new Map();
  for (const election of register) {
    const sets = await Promise.all((election.local || []).map(id => {
      if (!originalIds.has(id) || byId.has(id)) throw Error("Invalid archive link: " + id);
      byId.set(id, election.id);
      return json("archive/" + id + ".json");
    }));
    const supplemental = election.file ? await json("register/" + election.file) : election.votes;
    const ballot = knownBallots.get(election.ballot);
    const regional = sets.flatMap(set => [
      ...set.contests.map(contest => placeName(contest.county)),
      ...(aggregates[set.id] || []).map(unit => unit.name),
    ]);
    const areas = [election.name, ...regional, ...Object.keys(supplemental || {}),
      ...(ballot?.regions || []).map(row => row.name), ballot?.area || "",
    ].flatMap(value => value.match(places) || []);
    const type = election.kind !== "改選" ? election.kind
      : /總統副總統/.test(election.name) ? "總統副總統"
      : /立法委員|立委/.test(election.name) ? "立法委員"
      : /國大代表|國民大會代表/.test(election.name) ? "國民大會代表"
      : /監察委員/.test(election.name) ? "監察委員"
      : /省長|省議員/.test(election.name) ? "省級選舉"
      : /市長|縣長/.test(election.name) ? "直轄市長及縣市長"
      : /議員/.test(election.name) ? "直轄市及縣市議員" : "原住民區公職";
    const year = election.date.slice(0, 4);
    const common = election.kind === "改選" && election.name === "總統副總統" ? "president"
      : election.kind === "改選" && election.name === "立委（政黨票）" ? "partylist" : "";
    let title = election.name;
    if (common === "president") title = `第${9 + (Number(year) - 1996) / 4}任總統副總統選舉`;
    if (election.kind === "改選" && election.name.startsWith("臺灣省議員")) {
      const term = year === "1989" ? 9 : 10;
      title = election.name.replace("臺灣省議員", `臺灣省議會第${term}屆議員`);
    }
    if (election.name === "臺灣省長") title = "臺灣省第1屆省長選舉";
    if (election.name === "國大代表（政黨票）") title = "任務型國民大會代表選舉（政黨票）";
    if (election.name === "第六次增額立法委員") title = "第1屆第6次增額立法委員選舉";
    if (election.kind === "改選" && /^(立法委員（|立委（)/.test(election.name)) {
      const terms = {1992:2,1995:3,1998:4,2001:5,2004:6,2008:7,2012:8,2016:9,2020:10,2024:11};
      if (terms[year]) title = `第${terms[year]}屆立法委員選舉${election.name.slice(election.name.indexOf("（"))}`;
    }
    election.workbench = { type, title, areas: [...new Set(areas.map(area => area.replaceAll("台", "臺")))].sort() };
    if (common) election.workbench.election = common === "president" && year === "2024" ? common : common + "_" + year;
    if (election.kind === "改選" && election.name === "立法委員（區域）" && year === "2024")
      election.workbench.election = "legislator";
  }
  const missing = catalog.entries.filter(e => !/^(村里長|鄉鎮市長|鄉鎮市民代表)/.test(e.office) && !byId.has(e.id));
  if (missing.length) throw Error("Missing archive records: " + missing.map(e => e.id).join(", "));
  for (const entry of catalog.entries.filter(e => !byId.has(e.id))) {
    const archive = await json("archive/" + entry.id + ".json");
    const byElection = /補選/.test(entry.office);
    register.push({
      id: entry.id, date: entry.election_date || String(entry.year || ""),
      kind: byElection ? "補選" : "改選", name: entry.office,
      source: "https://db.cec.gov.tw/ElecTable", status: "原始資料", local: [entry.id],
      workbench: {
        title: byElection ? entry.title : entry.office + "選舉", type: byElection ? "補選" : entry.office.replace(/（.*）/g, ""),
        areas: [...new Set(archive.contests.map(c => placeName(c.county)).filter(n => n.match(places)))].sort(),
      },
    });
  }
  register.sort((a,b) => b.date.localeCompare(a.date));
  await writeFile(directory + "/election-index.json", JSON.stringify(register));
}
