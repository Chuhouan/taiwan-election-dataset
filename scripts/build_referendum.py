"""Build the separate referendum series from the supplied CEC CSVs and published totals.

Run python scripts/build_referendum.py [path-to-2018_2021公投_2022修憲複決].
No network, scraping, OCR or third-party packages are required to reproduce it.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "votedata/votedata/2018_2021公投_2022修憲複決"
PDF = "https://web.cec.gov.tw/api/file/"
REPORTS = {
    "2004-03-20": "3c512c0a-0794-47ed-81e6-7431a7a6d186",
    "2008-01-12": "f505d024-44a8-4373-84a5-c97a237e1c3b",
    "2008-03-22": "494e8708-3ad1-46af-b004-bf7968bb843a",
    "2018-11-24": "0132581c-18b5-4951-bc24-3cc083924666",
    "2021-12-18": "a566973b-2320-4262-a294-20c4fea7ea54",
    "2022-11-26": "13286564-5a1e-45ec-aa18-7b19a88f8af2",
    "2025-08-23": "ee7ce76f-068d-474e-af88-99c485d77511",
    "2026-11-28": "6d22347d-1d4f-485a-8f93-c392ad99e224",
    "local": "622aafa8-2a15-4b40-9eb9-63b16f98d674",
}
# National summary sheets. Dates use Gregorian years. Each tuple is
# (date, short topic, yes, no, invalid, eligible, approved).
# Rows 7–20 are control totals only. Display results there come from CSV.
NATIONAL = {
    1: ("2004-03-20", "增購防衛裝備", 6511216, 581413, 359711, 16497746, False),
    2: ("2004-03-20", "推動兩岸和平協商", 6319663, 545911, 578574, 16497746, False),
    3: ("2008-01-12", "處理政黨不當取得財產", 3891170, 363494, 296217, 17277720, False),
    4: ("2008-01-12", "追究重大施政損害責任", 2304136, 1656890, 544901, 17277720, False),
    5: ("2008-03-22", "以台灣名義加入聯合國", 5529230, 352359, 320088, 17313854, False),
    6: ("2008-03-22", "彈性名義重返聯合國", 4962309, 724060, 500749, 17313854, False),
    7: ("2018-11-24", "逐年調降火力發電量", 7955753, 2109157, 715140, 19757067, True),
    8: ("2018-11-24", "停止新建與擴建燃煤機組", 7599267, 2346316, 823945, 19757067, True),
    9: ("2018-11-24", "維持日本五縣食品進口禁令", 7791856, 2231425, 756041, 19757067, True),
    10: ("2018-11-24", "民法婚姻限定一男一女", 7658008, 2907429, 459508, 19757067, True),
    11: ("2018-11-24", "國中小不實施同志教育", 7083379, 3419624, 507101, 19757067, True),
    12: ("2018-11-24", "民法婚姻以外保障同性伴侶", 6401748, 4072471, 540757, 19757067, True),
    13: ("2018-11-24", "以台灣名義參加國際賽事", 4763086, 5774556, 505153, 19757067, False),
    14: ("2018-11-24", "以民法保障同性婚姻", 3382286, 6949697, 608484, 19757067, False),
    15: ("2018-11-24", "性別平等教育納入同志教育", 3507665, 6805171, 619001, 19757067, False),
    16: ("2018-11-24", "廢除核電停運年限", 5895560, 4014215, 922960, 19757067, True),
    17: ("2021-12-18", "核四啟封商轉", 3804689, 4262517, 78494, 19825468, False),
    18: ("2021-12-18", "禁止進口含萊克多巴胺豬肉", 3936386, 4131371, 78108, 19825468, False),
    19: ("2021-12-18", "公投與選舉同日舉行", 3951677, 4120243, 73273, 19825468, False),
    20: ("2021-12-18", "第三天然氣接收站遷址", 3901171, 4163464, 80819, 19825468, False),
    21: ("2025-08-23", "核三確認安全後繼續運轉", 4341432, 1511693, 53245, 20002091, False),
    22: ("2026-11-28", "使用核電並廢除非核家園政策", 7434677, 4557768, 567352, 20003835, True),
}
HSC = ("2021-12-18", "廢污水專管回收", 131816, 19581, 3526, 357083, True)
AMENDMENT = ("2022-11-26", "公民權年齡降至 18 歲", 5647102, 5016427, 682403, 19239392, False)

# CEC local results sheet through 2021. The older rows only report a rounded
# turnout percentage. Do not infer turnout counts or invalid votes from it.
LOCAL = (
    ("2008", "高雄市", 1, "縮減中小學班級人數", 56375, 5432, 1159368, 5.35, False),
    ("2009", "澎湖縣", 1, "觀光度假區附設賭場", 13316, 17440, 73651, 42.16, False),
    ("2012", "連江縣", 1, "觀光度假區附設賭場", 1795, 1341, 7762, 40.76, True),
    ("2016", "澎湖縣", 2, "觀光度假區附設賭場", 6210, 26598, 83469, 39.56, False),
    ("2017", "金門縣", 1, "觀光度假區開放部分博弈", 2705, 24368, 114426, 24.17, False),
)
# Official county sheets, columns C1, C2, D, B. Exclude provincial subtotals.
COUNTY_SHEETS = {
    21: "2d23702f-33fc-4e57-96c1-ae3ab874658a",
    22: "965083a8-6a96-4fdd-8e63-143d8f9ddaab",
}
COUNTIES = {
    "臺北市": ((475405, 150152, 4330, 2087808), (869730, 540097, 48764, 2072492)),
    "新北市": ((777046, 262784, 8083, 3501235), (1296610, 816546, 87969, 3509429)),
    "桃園市": ((429306, 98886, 4022, 1971813), (729291, 401606, 41158, 1993309)),
    "臺中市": ((645486, 212952, 11142, 2416540), (926319, 549138, 60091, 2431916)),
    "臺南市": ((281553, 141687, 3001, 1600962), (539682, 401658, 49536, 1599159)),
    "高雄市": ((423651, 229579, 3768, 2358186), (798719, 600710, 62878, 2352968)),
    "新竹縣": ((149516, 36135, 2639, 488509), (204145, 89910, 11979, 493509)),
    "苗栗縣": ((113477, 17612, 1457, 457783), (192079, 79664, 14239, 456652)),
    "彰化縣": ((222117, 56089, 2943, 1042775), (398118, 212645, 41426, 1035570)),
    "南投縣": ((136907, 53895, 3712, 410405), (170906, 83976, 13110, 408254)),
    "雲林縣": ((98165, 29429, 1104, 567994), (202954, 125596, 29461, 563263)),
    "嘉義縣": ((71315, 27545, 722, 424950), (144081, 91700, 22967, 420411)),
    "屏東縣": ((120720, 90460, 2186, 688202), (243082, 165848, 29647, 682412)),
    "宜蘭縣": ((62075, 26003, 715, 388906), (129589, 101022, 13914, 388314)),
    "花蓮縣": ((63040, 9956, 833, 271519), (111140, 47647, 7954, 270026)),
    "臺東縣": ((37858, 7191, 449, 181146), (71460, 33549, 7329, 180320)),
    "澎湖縣": ((13180, 4012, 143, 94412), (27805, 16091, 3115, 94884)),
    "基隆市": ((70703, 17895, 660, 318691), (119890, 64639, 6180, 317140)),
    "新竹市": ((89585, 21123, 757, 370898), (143456, 75899, 7085, 374369)),
    "嘉義市": ((43674, 17279, 371, 221496), (74970, 50162, 5533, 223089)),
    "金門縣": ((14524, 893, 176, 125917), (34716, 8483, 2586, 124271)),
    "連江縣": ((2129, 136, 32, 11944), (5935, 1182, 431, 12078)),
}
# Historical county counts retain that year's 25 units. Each tuple is
# (yes, no, invalid, eligible), in ballot order 1–6. Cases 1/2 are grouped
# by county (or municipality) from all 368 town rows in download_ptick.
# Cases 3–6 are from rpt02.xls, R1/R2, omitting the two province totals.
EARLY_SHEETS = (
    "eb7c1669-2ebf-41ce-9fce-7636fcb909bc",
    "159c9958-c623-4e95-9bc6-75d382f0bbea",
    "ed211b3b-3a39-4f50-826c-01d960fc747e",
)
EARLY = {
    "臺北市": ((688665, 55559, 27764, 1976682), (686235, 43499, 42040, 1976682), (453450, 33070, 21287, 2034295), (220909, 235777, 45455, 2034295), (609793, 32623, 24242, 2038575), (551427, 76094, 38912, 2038575)),
    "高雄市": ((512095, 40247, 21681, 1116794), (502110, 37753, 33853, 1116794), (327113, 29102, 19267, 1160968), (162101, 165164, 41713, 1160968), (455979, 25367, 20162, 1163135), (409436, 58003, 32289, 1163135)),
    "臺北縣": ((1006133, 96634, 51619, 2684484), (984920, 85159, 82192, 2684484), (647904, 60964, 42227, 2868760), (383865, 284816, 76177, 2868760), (904455, 60931, 46194, 2877296), (812510, 124547, 71987, 2877296)),
    "宜蘭縣": ((147755, 13280, 9228, 337825), (141486, 13389, 15248, 337825), (79561, 6727, 7499, 346296), (50135, 28761, 13991, 346296), (122566, 7500, 8502, 346882), (108088, 15625, 14383, 346882)),
    "桃園縣": ((450545, 46858, 26877, 1272814), (442969, 41685, 39099, 1272814), (267168, 28423, 20619, 1391383), (175337, 106175, 33010, 1391383), (388872, 30832, 24239, 1396204), (351468, 55976, 35892, 1396204)),
    "新竹縣": ((85861, 10106, 6034, 323105), (84269, 8851, 8828, 323105), (44546, 5312, 4141, 357238), (32961, 15278, 5717, 357238), (68734, 6253, 4721, 358392), (62873, 9957, 6870, 358392)),
    "苗栗縣": ((117972, 12946, 8169, 407563), (113490, 11920, 13048, 407563), (60554, 6565, 6154, 419496), (41911, 21417, 9423, 419496), (87936, 6363, 6142, 420123), (79581, 11550, 9259, 420123)),
    "臺中縣": ((447669, 47451, 27942, 1070692), (433151, 45127, 44014, 1070692), (246864, 24712, 20212, 1132185), (159194, 98064, 32936, 1132185), (368684, 25681, 23364, 1135112), (331804, 49716, 35013, 1135112)),
    "彰化縣": ((389606, 39769, 27938, 947344), (373160, 37796, 45639, 947344), (218784, 23456, 24779, 979956), (144992, 80719, 40046, 979956), (311317, 20842, 24496, 981148), (280308, 39689, 36319, 981148)),
    "南投縣": ((143906, 14362, 10486, 396371), (137163, 14082, 17238, 396371), (68726, 7597, 6957, 404483), (45959, 25728, 11003, 404483), (106759, 7514, 7991, 404933), (94860, 14864, 12284, 404933)),
    "雲林縣": ((246352, 18433, 14389, 552700), (231341, 19797, 27689, 552700), (128410, 12279, 14006, 557334), (88636, 40393, 23905, 557334), (187950, 11935, 15207, 557616), (167821, 22917, 23822, 557616)),
    "嘉義縣": ((200909, 17018, 14628, 421840), (187173, 18203, 26933, 421840), (106940, 11010, 12659, 427630), (69923, 37217, 22018, 427630), (158082, 10069, 12584, 427774), (141846, 18841, 19338, 427774)),
    "臺南縣": ((426179, 30889, 27814, 826130), (407805, 32996, 43554, 826130), (244437, 20075, 21089, 853194), (148029, 90876, 43318, 853194), (353740, 19926, 22819, 854155), (316401, 42753, 36384, 854155)),
    "高雄縣": ((435106, 35452, 22030, 919535), (416865, 37615, 37895, 919535), (263547, 26239, 22019, 952136), (156930, 108709, 41763, 952136), (375289, 23168, 22389, 953503), (331141, 51138, 36794, 953503)),
    "屏東縣": ((301284, 22518, 16646, 669471), (284409, 25754, 29932, 669471), (175396, 15496, 16044, 678700), (106126, 63720, 33718, 678700), (246402, 14490, 17087, 679051), (214627, 31955, 30075, 679051)),
    "臺東縣": ((36951, 3748, 2635, 180239), (34578, 3777, 4926, 180239), (18286, 1951, 1758, 177896), (12207, 6929, 2671, 177896), (27408, 1954, 2032, 177832), (23948, 3954, 3277, 177832)),
    "花蓮縣": ((49450, 5155, 3082, 259293), (47365, 4722, 5499, 259293), (25178, 3042, 2400, 260676), (16824, 9658, 3952, 260676), (38887, 3181, 2918, 260788), (35340, 5333, 4334, 260788)),
    "澎湖縣": ((21357, 1566, 1172, 69543), (20234, 1717, 2142, 69543), (12903, 957, 1063, 72058), (7607, 4722, 2314, 72058), (16086, 711, 1016, 72163), (14222, 1747, 1791, 72163)),
    "基隆市": ((88721, 8655, 4258, 290348), (86848, 8079, 6682, 290348), (45057, 4430, 2709, 297424), (27302, 20051, 4534, 297424), (72270, 4818, 3203, 297709), (65105, 9879, 5137, 297709)),
    "新竹市": ((95680, 9315, 4939, 271864), (94329, 7940, 7642, 271864), (58073, 6227, 3868, 288776), (36221, 24605, 6760, 288776), (81740, 5843, 4192, 289786), (74099, 10976, 6359, 289786)),
    "臺中市": ((272973, 25067, 13543, 710162), (270974, 21074, 19210, 710162), (175268, 16958, 11156, 767070), (99828, 83813, 18846, 767070), (242321, 15804, 11851, 769608), (220595, 31583, 17502, 769608)),
    "嘉義市": ((87850, 6965, 4156, 193347), (85550, 6623, 6743, 193347), (52680, 4585, 3511, 200461), (29112, 23608, 7397, 200461), (75181, 4237, 3684, 200780), (69014, 8578, 5384, 200780)),
    "臺南市": ((257140, 19259, 12608, 547508), (252140, 18244, 18447, 547508), (169331, 14145, 10687, 576493), (87063, 80411, 24115, 576493), (227477, 12152, 10980, 577857), (204472, 28181, 17260, 577857)),
    "金門縣": ((939, 128, 61, 45353), (972, 87, 68, 45353), (852, 139, 86, 64947), (792, 241, 101, 64947), (1148, 137, 65, 65572), (1155, 183, 74, 65572)),
    "連江縣": ((118, 33, 12, 6739), (127, 22, 13, 6739), (142, 33, 20, 7865), (172, 38, 18, 7865), (154, 28, 8, 7860), (168, 21, 10, 7860)),
}
KEYS = ("prv_code", "city_code", "area_code", "dept_code", "li_code")


def extract(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        result = {}
        for row in csv.DictReader(f):
            if row["li_code"] != "0000" or row.get("tbox_no", "0000") != "0000":
                continue
            key = tuple(row[k] for k in KEYS)
            if key in result:
                raise ValueError(f"{path}: duplicate {key}")
            result[key] = row
        return result


def check(rows, parent, expected):
    counts = [sum(row[k] for row in rows) for k in ("yes", "no", "invalid", "eligible")]
    if len(rows) != expected or counts != [parent[k] for k in ("yes", "no", "invalid", "eligible")]:
        raise ValueError(f"Invalid child count or subtotals for {parent.get('name', 'total')}")


def totals(yes, no, invalid, eligible):
    if min(yes, no, invalid or 0) < 0 or not 0 < yes + no + (invalid or 0) <= eligible:
        raise ValueError("Invalid electorate or votes")
    return dict(yes=yes, no=no, invalid=invalid, eligible=eligible)


def read_local(folder, control, local):
    paths = [folder / f"{key}.csv" for key in ("rfarea", "rfprof", "rftckt")]
    names, profiles, results = map(extract, paths)
    if not names.keys() == profiles.keys() == results.keys():
        raise ValueError(f"{folder}: inconsistent coverage")
    top = ("10", "018", "00", "000", "0000") if local else ("00", "000", "00", "000", "0000")
    groups, rows = [], {}
    for key, p in profiles.items():
        v = results[key]
        a, b, e = (int(p[k]) for k in ("agree_ticket", "disagree_ticket", "votable_population"))
        invalid = int(p["invalid_ticket"])
        if ([a, b, e] != [int(v[k]) for k in ("agree_ticket", "disagree_ticket", "votable_population")]
                or a + b != int(p["valid_ticket"]) or a + b + invalid != int(p["vote_ticket"])):
            raise ValueError(f"{folder}: inconsistent votes at {key}")
        row = dict(name=names[key]["area_name"].strip(), **totals(a, b, invalid, e))
        rows[key] = row
        if key != top and (local or key[3] == "000"):
            groups.append(row)
    if not local:
        towns = 0
        for key, county in rows.items():
            if key == top or key[3] != "000":
                continue
            children = [r for k, r in rows.items() if k[:3] == key[:3] and k[3] != "000"]
            check(children, county, len(children))
            county["children"] = children
            towns += len(children)
        if towns != 368:
            raise ValueError(f"{folder}: incomplete towns")
    total = rows[top]
    del total["name"]
    if total != totals(*control[2:6]) or results[top]["vote_result"] != ("Y" if control[6] else "N"):
        raise ValueError(f"{folder}: summary mismatch")
    check(groups, total, 3 if local else 22)
    hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
    return dict(total=total, regions=groups, source=folder.name, sha256=hashes)


def build(path):
    def pdf(uid):
        return f"{PDF}{uid}.pdf"

    out = []
    seen = set()
    for folder in sorted(path.iterdir()):
        if not folder.is_dir() or not (folder / "rfprof.csv").exists():
            continue
        n = int(re.match(r"第(\d+)案", folder.name)[1])
        local, amendment = "新竹市" in folder.name, "修憲" in folder.name
        row = HSC if local else AMENDMENT if amendment else NATIONAL[n]
        kind = "local" if local else "amendment" if amendment else "general"
        report = pdf(REPORTS["local" if local else row[0]])
        if row[0].startswith("2021") and not local:
            report += "#page=77"
        out.append(dict(kind=kind, date=row[0], area="新竹市" if local else "全臺",
                        number=n, title=row[1], passed=row[6], report=report,
                        **read_local(folder, row, local)))
        seen.add((kind, n))
    if len(out) != 16 or seen != {("general", i) for i in range(7, 21)} | {("amendment", 1), ("local", 1)}:
        raise ValueError("Expected 16 CSV series")
    for n, (date, title, yes, no, invalid, electorate, passed) in NATIONAL.items():
        if ("general", n) in seen:
            continue
        proposal = dict(kind="general", date=date, area="全臺", number=n, title=title, passed=passed,
                        total=totals(yes, no, invalid, electorate), report=pdf(REPORTS[date]), regions=[])
        if n in COUNTY_SHEETS:
            proposal["regionReport"] = pdf(COUNTY_SHEETS[n])
            proposal["regions"] = [dict(name=name, **totals(*v[n - 21])) for name, v in COUNTIES.items()]
            check(proposal["regions"], proposal["total"], 22)
        elif n <= 6:
            proposal["regionReport"] = PDF + EARLY_SHEETS[(n - 1) // 2] + ".zip"
            proposal["regions"] = [dict(name=name, **totals(*v[n - 1])) for name, v in EARLY.items()]
            check(proposal["regions"], proposal["total"], 25)
        out.append(proposal)
    for date, place, n, title, yes, no, e, turnout, passed in LOCAL:
        out.append(dict(kind="local", date=date, area=place, number=n, title=title, passed=passed,
                        total=dict(**totals(yes, no, None, e), turnout=turnout),
                        report=pdf(REPORTS["local"]), regions=[]))
    return sorted(out, key=lambda r: (-int(r["date"][:4]), r["kind"], r["number"]))


if __name__ == "__main__":
    series = build(Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE)
    target = ROOT / "public/referendum.json"
    with target.open("w", encoding="utf-8", newline="\n") as out:
        json.dump(series, out, ensure_ascii=False, separators=(",", ":"))
        out.write("\n")
    print(f"{len(series)} proposals -> {target} ({target.stat().st_size} bytes)")
