"""Extract only declared list winners, retaining original party code and rank."""
import csv
import hashlib
import json
from pathlib import Path

project = Path(__file__).resolve().parents[1]
root = project.parent / 'votedata/votedata/voteData'
folders = ['2005任務型國代', '2008立委', '20120114-總統及立委',
           '2016總統立委', '2020總統立委', '2024總統立委']
data = {}
for folder in folders:
    year = folder[:4]
    base = root / folder
    if year != '2005':
        base /= '不分區政黨'
    suffix = '_T4.csv' if year == '2016' else '.csv'
    source = base / ('elrepm' + suffix)
    groups = {}
    with source.open(encoding='utf-8-sig', newline='') as f:
        for row in csv.reader(f):
            if row[9].strip() in ('*', '!'):
                code = row[0].strip().strip("'")
                groups.setdefault(code, []).append([int(row[1]), row[2].strip()])
    with (base / ('elretks' + suffix)).open(encoding='utf-8-sig', newline='') as f:
        counts = {r[0].strip().strip("'"): int(r[4]) for r in csv.reader(f) if int(r[4])}
    # The 2005 file contains only one party's single winner.
    if year == '2005':
        assert set(groups) == {'9'}
    else:
        assert set(counts) == set(groups)
    assert all(len(m) == counts[p] for p, m in groups.items())
    assert sum(counts.values()) == (300 if year == '2005' else 34)
    data[year] = dict(file=source.relative_to(root).as_posix(),
                      sha256=hashlib.sha256(source.read_bytes()).hexdigest(), groups=groups)
(project / 'src/data/chamber-lists.json').write_text(
    json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
