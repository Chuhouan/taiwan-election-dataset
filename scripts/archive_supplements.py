"""Supplement the legacy el* archive with cand.csv + prof.csv batches.

Run after archive.py. Idempotent, deterministic, no changes to old contest files.
Election year and scope come from the source directory. Official status is
stored separately because these candidate lists contain no elected flags.
"""
import csv
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "votedata/votedata"
DIST = ROOT / "dist"
FORMAT = "cand-prof-v1"
CEC = "https://web.cec.gov.tw/"
TAIPEI_TAICHUNG = "central/article/45353"
MARCH_2019 = "772b855a-57c9-4ea4-b4be-384987d38650.pdf#page=11"
# Keys identify the original elections. Names are checked independently of rank.
# Vote counts are regression checks against the source snapshot, not a claim
# that every cited notice includes counts.
RESULT = {
    "2019臺北市2": ("何志偉", 38591, TAIPEI_TAICHUNG),
    "2019臺中市5": ("沈智慧", 49230, TAIPEI_TAICHUNG),
    "2019新北市3": ("余天", 56888, MARCH_2019),
    "2019臺南市2": ("郭國文", 62858, MARCH_2019),
    "2019金門縣": ("陳玉珍", 7117, MARCH_2019),
    "2019彰化縣1": ("柯呈枋", 47835, MARCH_2019),
    "2022臺中市2": ("林靜儀", 88752, "central/article/45830"),
    "2022嘉義市": ("黃敏惠", 59874, "central/article/37737"),
    "2023臺北市3": ("王鴻薇", 60519, "c57e3bdb-6172-488c-b6c0-053d81dd11b2.pdf"),
    "2023南投縣2": ("蔡培慧", 45218, "0b08cead-3755-4d5c-b3d1-734d631b056c.pdf"),
    "2023彰化縣北斗鎮": ("顏宏霖", 5697, "95c0c979-ee15-4954-9c0c-3caa5dfb9efb.pdf"),
    "2023花蓮縣富里鄉": ("江東成", 1962, "bb026e54-ac5e-48ef-87a2-e4598fef5c89.pdf"),
    "2024臺東縣大武鄉": ("王景昌", 1364, "7b6a1e38-bb41-4048-8d87-e57783db23ee.pdf"),
    "2024苗栗縣苗栗市": ("余文忠", 12950, "94f438f0-cbf3-48d1-9917-ee1ac64c6c1b.pdf#page=4"),
    "2024屏東縣長治鄉": ("吳亮慶", 4241, "45c53ba1-c9db-4f60-a80b-878aff207925.pdf"),
    "2024雲林縣虎尾鎮": ("林嘉弘", 10657, "7ad2a8fe-c228-46c0-95af-3ef9aefc7021.pdf"),
    "2024雲林縣麥寮鄉": ("許忠富", 9047, "15570575-ab02-4cab-a4dc-d69c60eafb35.pdf"),
    "2024臺中市15": ("吳建德", 1060, "7d8dc6f7-1889-46b9-b473-d413b209cb91.pdf"),
    "2024新竹縣7": ("陳星宏", 4480, "3c136e88-b127-4ca9-a4c9-6fce223b5f42.pdf"),
    "2024宜蘭縣4": ("黃雯如", 3994, "c0b9dfd1-a444-48f9-bb0f-367f9a0de31a.pdf#page=5"),
    "2024臺東縣16": ("董昌華", 374, "da8ac6fe-9fac-40d8-b228-3c74b173b7c1.pdf#page=3"),
    "2025南投縣草屯鎮": ("簡賜勝", 26505, "9dd4fa78-e362-4dfc-9512-9b6901ed4732.pdf"),
    "2025屏東縣新埤鄉": ("曾明輝", 1547, "2c85e2f9-78ec-4284-a1e5-07fe715658a0.pdf"),
    "2025臺東縣蘭嶼鄉": ("吳清美", 623, "d0be47b5-59da-48da-b093-8fabc3e018a7.pdf"),
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, obj):
    path.write_bytes(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(path):
    data = path.read_bytes()
    for encoding in ("utf-8-sig", "cp950", "big5hkscs"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise ValueError(f"Unknown encoding in {path}")
    return [[x.strip() for x in row] for row in csv.reader(text.splitlines()) if any(row)]


def read_batch(directory):
    batch = directory.name
    year = int(batch[:4])
    legislature = "立法委員" in batch
    council = "議會" in batch
    rerun = "重行" in batch
    office = ("立法委員（區域）補選" if legislature else
              "縣市議員補選" if council else
              "縣市長重行選舉" if rerun else "鄉鎮市長補選")
    county = re.search(r"[\u4e00-\u9fff]{2}[市縣]", batch)[0]
    town = "" if legislature or council or rerun else batch[7:].split("第")[0]
    district = re.search(r"第([0-9]+)選舉區", batch)
    unit = district[1] if district else town
    label = county + (" · 第" + unit + "選舉區" if district else " · " + town if town else "")
    winner, expected, citation = RESULT[str(year) + county + unit]
    source = CEC + (citation if citation.startswith("central/") else "api/file/" + citation)
    relative = directory.relative_to(SOURCE).as_posix()
    code = "a" + hashlib.sha256(relative.encode()).hexdigest()[:14]
    cand, prof = directory / "cand.csv", directory / "prof.csv"
    header, *people = rows(cand)
    columns, *stations = rows(prof)
    n = len(people)
    if [x[0] for x in people] != list(map(str, range(1, n+1))) or (
            columns[3:n+3] != ["號次" + str(i+1) for i in range(n)] or
            not columns[n+3].startswith("有效票") or not columns[n+9].startswith("選舉人數")):
        raise ValueError(f"Registration mismatch in {batch}")
    counts = [0] * (n + 7)
    seen = set()
    for r in stations:
        station = int(r[2])
        # One release contains blank trailing cells. Keep all nonempty columns.
        if station in seen or any(r[n+11:]):
            raise ValueError(f"Duplicate station or unknown columns in {batch} #{station}")
        seen.add(station)
        votes = [int(v.replace(",", "")) for v in r[3:n+10]]
        valid, invalid, cast, retained, issued, unused, eligible = votes[n:]
        if (min(votes) < 0 or sum(votes[:n]) != valid or valid + invalid != cast or
                cast + retained != issued or issued + unused != eligible):
            raise ValueError(f"Unbalanced station in {batch} #{station}")
        counts = [a + b for a, b in zip(counts, votes)]
    valid, invalid, cast, _, _, _, eligible = counts[n:]
    candidates = [
        dict(ballot=int(ballot), name=name, party=party or "未註記", partyCode=None,
             votes=value, share=value/valid*100, elected=False, electedFlag="", seats=None)
        for (ballot, name, party), value in zip(people, counts)
    ]
    candidates.sort(key=lambda c: (-c["votes"], c["ballot"]))
    if [r["votes"] for r in candidates if r["name"] == winner] != [expected]:
        raise ValueError(f"Winner evidence mismatch in {batch}")
    # No raw district codes in these CSVs. Use the source folder as provenance,
    # an opaque batch key for routing, and a human-readable scope, not fake codes.
    contest = dict(id=code, name=label, county=county, town=town,
                   scope=[label], ticketScope=[label], profileScope=[label],
                   scopeCorrespondence="投開票所依同目錄號次加總", stations=len(seen),
                   validVotes=valid, invalidVotes=invalid, eligible=eligible,
                   validVotesBasis="prof_station_sum", cast=cast, turnout=cast/eligible*100,
                   electedCount=0, allocatedSeats=None, verified=True, issues=[],
                   candidates=candidates,
                   officialResult=dict(elected_names=[winner], source=source,
                       note="原表未列當選標記。當選人另依選委會公告或審議紀錄核對。"))
    return dict(id=code, year=year, category="中央" if legislature else "地方",
                title=batch, office=office, sourceFormat=FORMAT, boundary_version=None,
                comparability_status="依該次投票範圍統計，無跨屆地理對應。",
                verification_status="每所逐項核對有效票、投票數、發出票、選舉人及當選名單。",
                sources=[dict(directory=relative, sha256={"cand":digest(cand), "prof":digest(prof)})],
                contests=[contest], issues=[])


def supplemental_record(item, asset):
    contest = item["contests"][0]
    return dict(dataset_id="archive:"+item["id"], election_id=str(item["year"])+":"+item["office"],
                geography_level="original_electoral_unit", asset="archive/"+asset.name,
                asset_sha256=digest(asset), boundary=None,
                source=dict(authority="選舉委員會", files=item["sources"], downloaded_at=None,
                            elected_notice=contest["officialResult"]["source"]),
                comparability=dict(grade="D", reason=item["comparability_status"],
                                   direct_difference_allowed=False),
                verification_status=dict(arithmetic_verified=1, contests=1, issues=0))


def main():
    path = DIST / "archive-catalog.json"
    catalog = load(path)
    prior = [e for e in catalog["entries"] if e.get("sourceFormat") != FORMAT]
    folders = [SOURCE / "2022年_嘉義市長重行選舉"]
    for name in ("鄉鎮市長及議員補選(2023年後)", "立委補選(2019年後)"):
        folders.extend(p.parent for p in (SOURCE/name).rglob("cand.csv"))
    extra = [read_batch(f) for f in sorted(folders)]
    codes = {e["id"] for e in extra}
    if len(codes) != len(extra) or len(codes) != 24 or codes.intersection(e["id"] for e in prior):
        raise ValueError("Missing or conflicting batches")
    registry_path = DIST / "dataset-registry.json"
    registry = load(registry_path)
    datasets = [r for r in registry["datasets"] if r["dataset_id"].removeprefix("archive:") not in codes]
    for item in extra:
        asset = DIST / "archive" / (item["id"] + ".json")
        save(asset, item)
        contest = item["contests"][0]
        entry = {k:item[k] for k in ("id","year","office","category","title","sources","sourceFormat")}
        entry.update(dataSHA256=digest(asset), contests=1, verifiedContests=1, issues=0,
                     scopeLabel=contest["name"], candidates=len(contest["candidates"]),
                     officialCorrections=0, winnerVerified=True)
        prior.append(entry)
        datasets.append(supplemental_record(item, asset))
    catalog["entries"] = prior
    save(path, catalog)
    registry["datasets"] = datasets
    registry["data_updated_at"] = registry["lineage_compiled_at"] = "2026-12-17"
    save(registry_path, registry)
    meta = DIST / "metadata.json"
    raw = meta.read_text(encoding="utf-8")
    original = json.loads(raw)
    original["assets"]["archive-catalog.json"] = digest(path)
    original["data_updated_at"] = registry["data_updated_at"]
    meta.write_bytes(json.dumps(original, ensure_ascii=False, indent=2).encode())
    print(f"{len(extra)} supplemental batches, {len(prior)} archive entries, {len(datasets)} dataset records")


if __name__ == "__main__":
    main()
