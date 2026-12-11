"""Publish a clean, citation-ready CSV dataset from the verified dist assets.

Every row is derived from the same verified JSON that the site renders
(dist/data.json, dist/history*.json, dist/history-counties.json,
dist/history-mayors.json, dist/history-party-list.json). The script
re-asserts the core arithmetic before writing so the published files
cannot silently drift from the checks in verify_all.py.

Output: dataset/  (README.md, MANIFEST.json, *.csv)
Usage: python scripts/export_dataset.py
"""
import csv, hashlib, json
from datetime import datetime, timezone, timedelta
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "dataset"
out.mkdir(exist_ok=True)

def read(name):
    return json.loads((root / "dist" / name).read_text(encoding="utf-8"))

def num(x):
    """Short fixed decimal, never loses an integer."""
    if x is None:
        return ""
    if isinstance(x, float):
        return f"{x:.4f}".rstrip("0").rstrip(".")
    return x

def write(name, header, rows):
    path = out / name
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(header)
        w.writerows(rows)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    print(f"  {name}: {len(rows)} rows  sha256={digest[:12]}")
    return {"file": name, "rows": len(rows), "sha256": digest}

# ---------------------------------------------------------------- source data
data = read("data.json")
counties = data["counties"]
history = read("history.json")["elections"]
leg_votes = read("parliament.json")
hc = read("history-counties.json")
mayors = read("history-mayors.json")
party_list = read("history-party-list.json")

# ------------------------------------------------------------- integrity gate
# Same invariants verify_all.py enforces; abort before publishing a bad file.
for r in data["president"].values():
    assert sum(c["votes"] for c in r["candidates"]) == r["total"]
for r in data["legislator"].values():
    assert sum(c["votes"] for c in r["candidates"]) == r["total"]
for e in history:
    assert sum(c["votes"] for c in e["candidates"]) == e["validVotes"]
assert {e["year"]: e["candidates"][0]["votes"] for e in history if e["year"] in (2008, 2012, 2024)} == {
    2008: 7659014, 2012: 6891139, 2024: 5586019}
assert sum(leg_votes["counts"].values()) == 113
for e in hc["elections"]:
    assert all(sum(c["votes"] for c in u["candidates"]) == u["validVotes"] for u in e["units"].values())

files = []

# 1. 2024 總統：鄉鎮市區層級
rows = []
for key, r in data["president"].items():
    county = counties.get(r["county"], r["county"])
    level = "全國" if r["county"] == "00000" else ("縣市" if r["town"] == "000" else "鄉鎮市區")
    for rank, c in enumerate(r["candidates"], 1):
        rows.append([r["county"], county, r["town"], r["name"], level, c["number"], c["name"], c["party"],
                     c.get("runningMate", ""), c["votes"], num(c["share"]), int(bool(c.get("elected"))), rank,
                     r["valid"], r["invalid"], r["cast"], r["eligible"], num(r.get("turnout")), num(r.get("margin"))])
rows.sort(key=lambda x: (x[0], x[2], x[5]))
files.append(write("president_2024_town.csv",
    ["county_code", "county_name", "town_code", "town_name", "level", "candidate_no", "candidate", "party",
     "running_mate", "votes", "vote_share_pct", "elected", "rank", "valid_votes", "invalid_votes", "cast_votes",
     "eligible_voters", "turnout_pct", "margin_pp"], rows))

# 2. 2024 區域立委：鄉鎮市區分部
rows = []
for key, r in data["legislator"].items():
    code = key.split(":")[0]
    district = r["district"]
    level = "選區合計" if r["town"] == "000" else "鄉鎮市區分部"
    for rank, c in enumerate(r["candidates"], 1):
        rows.append([code, counties.get(code, code), district, r["town"], r["name"], level, c["number"], c["name"],
                     c["party"], c["votes"], num(c["share"]), int(bool(c.get("elected"))), rank,
                     r["valid"], r.get("invalid", ""), r["cast"], r["eligible"], num(r.get("turnout")), num(r.get("margin"))])
rows.sort(key=lambda x: (x[0], x[2], x[3], x[6]))
files.append(write("legislator_2024_district_town.csv",
    ["county_code", "county_name", "district_no", "town_code", "town_name", "level", "candidate_no", "candidate",
     "party", "votes", "vote_share_pct", "elected", "rank", "valid_votes", "invalid_votes", "cast_votes",
     "eligible_voters", "turnout_pct", "margin_pp"], rows))

# 3. 2024 立委席次（113 席名單）
rows = []
for m in leg_votes["members"]:
    kind = m.get("kind", "")
    if kind == "不分區":
        area = f"名單第{m.get('rank', '')}名"
        votes = m.get("partyVotes", "")
        share = num(m.get("partyVoteShare"))
    else:
        area = m.get("county", "") + (":" + m["district"] if m.get("district") else "")
        votes = m.get("votes", "")
        share = num(m.get("voteShare"))
    rows.append([m.get("id", ""), m.get("name", ""), m.get("party", ""), kind, area, votes, share])
files.append(write("legislator_2024_seats_113.csv",
    ["member_id", "name", "party", "seat_kind", "area_or_list_rank", "votes", "vote_share_pct"], rows))

# 4. 歷屆總統全國
rows = []
for e in history:
    for rank, c in enumerate(e["candidates"], 1):
        rows.append([e["year"], c["name"], c["party"], c["votes"], num(c["share"]), int(bool(c["elected"])), rank,
                     e["validVotes"], e["cast"], e["eligible"], num(e["turnout"]), num(e["margin"])])
files.append(write("president_national_1996-2024.csv",
    ["year", "candidate", "party", "votes", "vote_share_pct", "elected", "rank", "valid_votes", "cast_votes",
     "eligible_voters", "turnout_pct", "margin_pp"], rows))

# 5. 歷屆總統縣市（統一 22 統計範圍）
rows = []
for e in hc["elections"]:
    for u in e["units"].values():
        originals = ";".join(f"{k}:{v}" for k, v in u.get("originalUnits", {}).items())
        for rank, c in enumerate(u["candidates"], 1):
            rows.append([e["year"], u["code"], u["name"], originals, c["name"], c["party"], c["votes"],
                         num(c["share"]), int(bool(c.get("elected"))), rank, u["validVotes"], u["cast"], u["eligible"],
                         num(u.get("turnout")), num(u.get("margin"))])
files.append(write("president_county_1996-2024.csv",
    ["year", "county_code", "county_name", "original_units", "candidate", "party", "votes", "vote_share_pct",
     "elected", "rank", "valid_votes", "cast_votes", "eligible_voters", "turnout_pct", "margin_pp"], rows))

# 6 & 7. 縣市長 / 立委政黨票，歷史縣市
for spec, fname in ((mayors, "mayor_county_history.csv"), (party_list, "legislator_party_list_county_history.csv")):
    rows = []
    for e in spec["elections"]:
        for u in e["units"].values():
            if u.get("available") is False:
                continue  # 缺資料保留 NA，不以 0 填充
            originals = ";".join(f"{k}:{v}" for k, v in u.get("originalUnits", {}).items())
            for rank, c in enumerate(u["candidates"], 1):
                rows.append([e["year"], u["code"], u["name"], originals, c["name"], c.get("party", ""), c["votes"],
                             num(c["share"]), int(bool(c.get("elected"))), rank, u["validVotes"], u["cast"],
                             u["eligible"], num(u.get("turnout")), num(u.get("margin"))])
    files.append(write(fname,
        ["year", "county_code", "county_name", "original_units", "candidate_or_party", "party", "votes",
         "vote_share_pct", "elected", "rank", "valid_votes", "cast_votes", "eligible_voters", "turnout_pct",
         "margin_pp"], rows))

# --------------------------------------------------------------- MANIFEST
meta = read("metadata.json")
manifest = {
    "dataset": "臺灣選舉觀測 · clean release",
    "generated_at": datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds"),
    "license": "CC BY 4.0（本專案整理與衍生欄位）；原始票數與當選結果依中央選舉委員會 Open Data 授權",
    "encoding": "UTF-8 with BOM (UTF-8-SIG)；可直接用 Excel 開啟",
    "unit_notes": {
        "county_code": "內政部縣市代碼（如 63000=臺北市）",
        "town_code": "鄉鎮市區代碼；000=縣市合計",
        "district_no": "區域立委選區編號（每縣市自 01 起）",
        "level": "全國 / 縣市 / 鄉鎮市區 / 選區合計 / 鄉鎮市區分部",
        "original_units": "歷史統計範圍在改制前的原始行政單位（code:name）",
    },
    "comparability": meta.get("comparability_status", {}),
    "sources": [s["url"] for s in meta.get("sources", [])],
    "files": files,
}
(out / "MANIFEST.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("Manifest written. Dataset export complete.")
