// 1994 台灣省議員／區域 elbase.csv. The governor file uses a different codebook.
const council1994 = [
  "臺北縣", "宜蘭縣", "桃園縣", "新竹縣", "苗栗縣", "臺中縣", "彰化縣",
  "南投縣", "雲林縣", "嘉義縣", "臺南縣", "高雄縣", "屏東縣", "臺東縣",
  "花蓮縣", "澎湖縣", "基隆市", "新竹市", "臺中市", "嘉義市", "臺南市",
];

export const placeName = name => name.replaceAll("台", "臺");
export function archivePlaceName(assetId, name) {
  if (assetId === "a71d8278c977a66" && /^01\d{3}$/.test(name))
    return council1994[Number(name.slice(2)) - 1] ?? name;
  return placeName(name).replace(/^(.+?[縣市]) · \1(?=第)/u, "$1 · ");
}
export const inArchiveScope = office => !/^(村里長|鄉鎮市民代表|鄉鎮市長)/.test(office);

export function correctionText(note) {
  return note === "原始CSV將兩人標記當選；依2010-01-15中選會正式公告，只有賴坤成當選。圖表依公告顯示，原始標記保留於CSV。"
    ? "原表標記兩人當選。依中選會 2010 年 1 月 15 日公告，僅賴坤成當選。"
    : note;
}

export const countyOf = name => placeName(name).match(/^(.*?[縣市])(?= · |第|選舉區|$)/)?.[1] || "";
export const voted = contest => contest.candidates.length > 0 && contest.candidates.every(c => c.votes != null);
export const validTotal = contest => contest.partial || !contest.valid ? null : contest.valid;
export const gap = contest => {
  const [a, b] = contest.candidates;
  return voted(contest) && !contest.partial && b ? a.votes - b.votes : null;
};

export function locationAliases(name) {
  const pairs = [["臺北縣", "新北市"], ["桃園縣", "桃園市"],
    ["臺中縣", "臺中市"], ["臺南縣", "臺南市"], ["高雄縣", "高雄市"]];
  return pairs.find(pair => pair.includes(name)) || [name];
}

const fromArchive = (raw, asset) => ({
  id: asset.id + ":" + raw.id,
  archive: asset.id,
  district: raw.scope?.[2],
  township: raw.town,
  name: archivePlaceName(asset.id, raw.name),
  county: countyOf(archivePlaceName(asset.id, raw.county)),
  valid: raw.validVotes,
  cast: raw.cast,
  eligible: raw.eligible,
  invalid: raw.invalidVotes,
  issues: raw.issues || [],
  correction: raw.officialResult,
  candidates: raw.candidates.map(c => ({
    ...c, elected: raw.officialResult ? raw.officialResult.elected_names.includes(c.name) : c.elected,
  })),
});

function fromSupplement(election, name, rows) {
  const county = countyOf(name) || (election.workbench.areas.length === 1 ? election.workbench.areas[0] : "");
  const partial = election.winnersOnly?.includes(name) || election.noRates?.includes(name) || rows.some(row => row[3] == null);
  return {
    id: name,
    county,
    name: placeName(name),
    partial,
    valid: partial ? null : rows.reduce((sum, row) => sum + row[3], 0),
    eligible: election.poll?.[0],
    cast: election.poll?.[1],
    invalid: election.poll?.[2],
    voteShareBasis: election.kind === "間接選舉" ? "cast" : null,
    candidates: rows.map(([ballot, name, party, votes, elected]) => ({
      ballot, name, party, votes, elected: elected === "是", tied: elected === "同票",
    })).sort((a, b) => (b.votes ?? -1) - (a.votes ?? -1)),
  };
}

function ballotContest(id, name, totals, county = "") {
  const { yes, no, invalid, eligible } = totals;
  const valid = yes + no;
  return {
    id, name: placeName(name), county, valid, eligible, invalid,
    cast: invalid == null ? null : valid + invalid,
    citizens: true,
    candidates: [{ name: "同意", votes: yes }, { name: "不同意", votes: no }].sort((a,b) => b.votes - a.votes),
    agree: valid ? yes / valid : null,
  };
}

export async function loadElectionContests(loadJSON, election) {
  if (election.parts) {
    const parts = await Promise.all(election.parts.map(part=>loadElectionContests(loadJSON,part)));
    return parts.flat();
  }
  if (election.total) {
    const all = election.ballot ? await loadJSON("referendum.json") : [];
    const ballot = all.find(b => (b.kind === "local" ? `local-${b.date.slice(0, 4)}-${b.area}-${b.number}` : `${b.kind}-${b.number}`) === election.ballot);
    const summary = ballotContest("total", ballot?.area || "投票結果", election.total, election.workbench.areas.length === 1 ? election.workbench.areas[0] : "");
    const counties = (ballot?.regions || []).map(r => ballotContest(r.name, r.name, r, countyOf(r.name)));
    return [summary, ...counties];
  }
  if (election.allocation) {
    const candidates = election.allocation.map(([name, votes, listed, overseas]) => ({
      name, votes, seats: listed + overseas, listed, overseas,
    })).sort((a, b) => b.votes - a.votes);
    return [{ id: "allocation", name: "席次分配", candidates, valid: candidates.reduce((sum, c) => sum + c.votes, 0), allocation: true }];
  }
  if (election.local) {
    const assets = await Promise.all(election.local.map(id => loadJSON("archive/" + id + ".json")));
    const contests = assets.flatMap(asset => asset.contests.map(raw => fromArchive(raw, asset)));
    if (["總統副總統", "立委（政黨票）", "臺灣省長", "國大代表（政黨票）"].includes(election.name)) {
      const countyReturns = await loadJSON("workbench-county-returns.json");
      return [...contests, ...assets.flatMap(asset => (countyReturns[asset.id] || []).map(unit => {
        const candidates = asset.contests[0].candidates.map((c, i) => ({
          ballot: c.ballot, name: c.name, party: c.party, votes: unit.votes[i],
        })).sort((a,b) => b.votes - a.votes);
        return {
          id: asset.id + ":" + unit.name, name: unit.name, county: unit.name, candidates,
          valid: unit.votes.reduce((sum, votes) => sum + votes, 0),
          cast: unit.cast, eligible: unit.eligible, invalid: unit.invalid,
        };
      }))];
    }
    return contests;
  }
  const rows = election.file ? await loadJSON("register/" + election.file) : election.votes;
  return Object.entries(rows || {}).map(([name, candidates]) => fromSupplement(election, name, candidates));
}
