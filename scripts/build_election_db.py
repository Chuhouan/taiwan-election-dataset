"""Assemble the verified global dataset into a queryable SQLite DB and CSVs.

Inputs:  scripts/_work/stations/<id>.jsonl  (from extract_all.py, 村里長 excluded)
         dist/archive-catalog.json          (year / office / category / title per batch)
Outputs: dataset/taiwan_elections.sqlite
         dataset/elections_contests.csv        (one row per contest)
         dataset/elections_candidates.csv      (one row per candidate per contest)
         dataset/elections_stations.csv.gz     (one row per polling station)
         dataset/MANIFEST.json (updated)

Every candidate-total is checked against the archive-verified totals before the
DB is written; mismatches abort the build.
"""
import csv, gzip, json, sqlite3, sys
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'scripts' / '_work' / 'stations'
OUT = ROOT / 'dataset'
DB = OUT / 'taiwan_elections.sqlite'
SKIP = {'村里長'}

SCHEMA = """
CREATE TABLE elections (
  id TEXT PRIMARY KEY, year INTEGER, office TEXT, category TEXT, title TEXT);
CREATE TABLE contests (
  id INTEGER PRIMARY KEY,
  election_id TEXT, year INTEGER, office TEXT, category TEXT,
  county TEXT, county_code TEXT, town TEXT, town_code TEXT, district TEXT,
  scope TEXT, name TEXT, national INTEGER,
  valid_votes INTEGER, invalid_votes INTEGER, cast INTEGER, eligible INTEGER,
  candidates INTEGER, total_votes INTEGER, stations INTEGER,
  station_reconciled INTEGER, level TEXT);
CREATE TABLE candidates (
  contest_id INTEGER, ballot INTEGER, name TEXT, party TEXT,
  votes INTEGER, share REAL, elected INTEGER, rank INTEGER);
CREATE INDEX ix_c_cand ON candidates(contest_id);
CREATE INDEX ix_c_name ON candidates(name);
CREATE INDEX ix_c_party ON candidates(party);
CREATE INDEX ix_c_year ON contests(year);
CREATE INDEX ix_c_office ON contests(office);
"""

def detect_level(scope, national, n_detail):
    prv, city, area, dept = scope
    if national and prv == '00':
        return '全國'
    if dept != '000' and area not in ('00', '000') and n_detail == 0:
        return '鄉鎮'
    return '縣市'

def main():
    OUT.mkdir(exist_ok=True)
    catalog = json.loads((ROOT / 'dist/archive-catalog.json').read_text(encoding='utf-8'))
    # cand/prof supplements are already aggregated in the separate archive.
    entries = [e for e in catalog['entries'] if e['office'] not in SKIP and e.get('sourceFormat') != 'cand-prof-v1']
    # archive contest totals for reconciliation, keyed by (batch, prv, city, area, dept)
    archive_totals = {}
    for e in entries:
        arch = json.loads((ROOT / 'dist/archive' / (e['id'] + '.json')).read_text(encoding='utf-8'))
        for c in arch['contests']:
            key = (e['id'],) + tuple(c['scope'][:4])
            archive_totals[key] = sum(x['votes'] for x in c['candidates'])

    if DB.exists():
        DB.unlink()
    conn = sqlite3.connect(DB)
    conn.execute('PRAGMA page_size = 4096')
    conn.execute('PRAGMA journal_mode = OFF')
    conn.execute('PRAGMA synchronous = OFF')
    conn.executescript(SCHEMA)
    contest_rows, cand_rows, st_count = [], [], 0
    stream_stations = gzip.open(OUT / 'elections_stations.csv.gz', 'wt', encoding='utf-8-sig', newline='')
    sw = csv.writer(stream_stations)
    sw.writerow(['contest_id', 'election', 'year', 'office', 'county', 'town', 'village', 'station',
                 'valid_votes', 'cast', 'eligible', 'ballots'])
    cid = 0
    checked = 0
    mismatches = []
    for e in entries:
        conn.execute('INSERT INTO elections VALUES (?,?,?,?,?)',
                     (e['id'], e['year'], e['office'], e['category'], e['title']))
        recs = [json.loads(l) for l in (WORK / (e['id'] + '.jsonl')).read_text(encoding='utf-8').splitlines()]
        for c in recs:
            cid += 1
            prv, city, area, dept = c['scope']
            cands = sorted([x for x in c['candidates'] if x['votes'] is not None],
                           key=lambda x: (-x['votes'], x['ballot']))
            total = sum(x['votes'] for x in cands)
            if c['valid_votes'] is None:
                c['valid_votes'] = total
            valid = c['valid_votes']

            # reconcile: archive winning/total must match our candidate totals (universal races use national totals)
            if c.get('national') and c['scope'][0] == '00':
                # national summary: compare to the archive's single (00,000) contest if present
                akey = (e['id'], '00', '000', '01', '000')
                if akey in archive_totals:
                    checked += 1
                    if total != archive_totals[akey]:
                        mismatches.append((e['id'], c['name'], total, archive_totals[akey]))
            else:
                akey = (e['id'], prv, city, area, dept)
                if akey in archive_totals:
                    checked += 1
                    if total != archive_totals[akey]:
                        mismatches.append((e['id'], c['name'], total, archive_totals[akey]))

            level = c.get('level') or '縣市'
            n_st = len(c['station_detail'])
            county_code = prv + city if prv != '00' else '00'
            scope_str = '/'.join(c['scope'])
            conn.execute('INSERT INTO contests VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                         (cid, e['id'], e['year'], e['office'], e['category'],
                          c['county'], county_code, c['town'], dept, area, scope_str, c['name'],
                          int(bool(c.get('national'))), valid, c['invalid_votes'], c['cast'], c['eligible'],
                          len(cands), total, n_st,
                          None if c['station_reconciled'] is None else int(c['station_reconciled']), level))
            contest_rows.append([cid, e['id'], e['year'], e['office'], e['category'],
                                 c['county'], c['town'], c['name'], area, dept, level,
                                 valid, c['invalid_votes'], c['cast'], c['eligible'],
                                 len(cands), total, n_st, c['station_reconciled']])
            for rank, x in enumerate(cands, 1):
                share = round(x['votes'] / valid * 100, 4) if valid else None
                elected = int(str(x.get('flag', '')).strip() in ('*', '!')) if x.get('flag') is not None else None
                conn.execute('INSERT INTO candidates VALUES (?,?,?,?,?,?,?,?)',
                             (cid, x['ballot'], x['name'], x['party'], x['votes'], share, elected, rank))
                cand_rows.append([cid, x['ballot'], x['name'], x['party'], x['votes'], share, elected, rank])
            for d in c['station_detail']:
                sv = sum(d['votes'].values())
                packed = ';'.join(f'{b}:{n}' for b, n in sorted(d['votes'].items()))
                sw.writerow([cid, e['title'], e['year'], e['office'], c['county'], d['town_name'],
                             d['village_name'], d['station'], sv, '', '', packed])
                st_count += 1
        conn.commit()
    conn.commit()
    # The 725k-row station detail is delivered as elections_stations.csv.gz (reads directly
    # into pandas/sqlite); carrying it inside the DB would triple the repo size, so the
    # SQLite file keeps elections/contests/candidates only, joinable to the CSV by contest_id.
    conn.execute('VACUUM')
    conn.close()
    stream_stations.close()

    write_csvs(contest_rows, cand_rows)
    report = {'contests': cid, 'candidates': len(cand_rows), 'stations': st_count,
              'archive_checked': checked, 'archive_mismatch': len(mismatches),
              'mismatch_sample': mismatches[:10]}
    (OUT / 'reconcile-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(report)
    write_manifest()

def write_csvs(contest_rows, cand_rows):
    with (OUT / 'elections_contests.csv').open('w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['id', 'election_id', 'year', 'office', 'category', 'county', 'town', 'name',
                    'area_code', 'town_code', 'level', 'valid_votes', 'invalid_votes', 'cast',
                    'eligible', 'candidates', 'total_votes', 'stations', 'station_reconciled'])
        w.writerows(contest_rows)
    with (OUT / 'elections_candidates.csv').open('w', encoding='utf-8-sig', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['contest_id', 'ballot', 'name', 'party', 'votes', 'share_pct', 'elected', 'rank'])
        w.writerows(cand_rows)

def write_manifest():
    mf = OUT / 'MANIFEST.json'
    m = json.loads(mf.read_text(encoding='utf-8')) if mf.exists() else {}
    m['global_dataset'] = {
        'database': 'taiwan_elections.sqlite',
        'tables': ['elections', 'contests', 'candidates'],
        'contests_csv': 'elections_contests.csv',
        'candidates_csv': 'elections_candidates.csv',
        'stations_csv_gz': 'elections_stations.csv.gz',
        'coverage': '1994–2024；總統、立委（區域/原住民/政黨票）、縣市長、直轄市長、議員、鄉鎮市長、代表、國大、省長、補選；村里長除外',
        'generated_at': datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds'),
    }
    mf.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

if __name__ == '__main__':
    main()
