"""Parallel extractor for CEC raw election data -> verified contest-level JSONL.

For each archive batch (excluding 村里長) we walk the raw CEC CSVs and emit one
JSONL record per *contest* (the natural aggregation unit of a ballot), carrying:
  * contest identity + location (county / town names from elbase),
  * candidate definitions (ballot, name, party) from elcand,
  * denominators (valid / invalid / cast / eligible) from elprof,
  * 投開票所 detail: one entry per (town, village, station) with per-candidate
    votes, reconciled against the contest total.

Two on-disk layouts are handled:
  A) dept = town, li = village, col6 = polling station   (e.g. 2022, 2024 立委)
  B) dept = town, li = polling station                   (e.g. 2014 mayors)
National / at-large offices registered once at (00/000) but distributed over
counties are emitted per county, plus one national total.

Outputs scripts/_work/stations/<id>.jsonl and a result dict per batch.
"""
import json, sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from election_extract_lib import read_rows, scope, to_int, find

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT.parent / 'votedata' / 'votedata' / 'voteData'
OUT = ROOT / 'scripts' / '_work' / 'stations'
SKIP_OFFICE = {'村里長'}
NATIONAL_OFFICES = ('總統', '政黨票', '國大')


def load(entry):
    folder = RAW / entry['sources'][0]['directory']
    cand_f, base_f, prof_f, tks_f, paty_f = (find(folder, p) for p in
                                             ('elcand', 'elbase', 'elprof', 'elctks', 'elpaty'))
    parties = {}
    if paty_f:
        for r in read_rows(paty_f):
            if len(r) >= 2:
                parties[r[0]] = r[1]
    bases = {scope(r): r[5] for r in read_rows(base_f) if len(r) >= 6}
    # second lookup map keyed by (prv, city, area, dept) ignoring the li column, so names
    # resolve whether the source nests villages under li or uses li='0000'
    bases4 = {}
    for k, v in bases.items():
        bases4.setdefault(k[:4], v)
    reg = {}
    for r in read_rows(cand_f):
        if len(r) < 15 or (len(r) > 15 and r[15].strip() == 'Y'):
            continue
        key = scope(r)[:4]
        ballot = str(to_int(r[5]))
        reg.setdefault(key, {})[ballot] = {'ballot': int(ballot), 'name': r[6],
                                            'party': parties.get(r[7], r[7])}
    prof4 = defaultdict(dict)   # (prv,city,area,dept) -> {valid,...} from li==0000 profile rows
    for r in read_rows(prof_f):
        if len(r) >= 10 and (r[5] or '').strip('0') == '':
            prof4[scope(r)[:4]] = dict(valid=to_int(r[6]), invalid=to_int(r[7]),
                                       cast=to_int(r[8]), eligible=to_int(r[9]))
    return cand_f, tks_f, parties, bases, reg, prof4


def classify(tks_f):
    """Return (units, contest_agg). A unit key is (prv,city,area,town,fine,station):
    fine = village/town code, station = 'S'+number or 'agg'. Every candidate-vote line is
    captured as a unit; a contest total row (li=0000 & dept=000 & no station) is a
    contest_agg. Redundant aggregate lines are removed when they equal the sum of their
    own finer units."""
    rows = read_rows(tks_f)
    units = defaultdict(dict)
    contest_agg = defaultdict(dict)
    flags = defaultdict(dict)     # (prv,city,area) -> {ballot: '*'/'!'/'?'/''}
    for r in rows:
        if len(r) < 10:
            continue
        prv, city, area, dept, li = scope(r)
        ballot = str(to_int(r[6])); votes = to_int(r[7]) or 0
        c6 = (r[5] or '').strip()
        c6z = c6.lstrip('0') == ''
        fl = (r[9] or '').strip()
        if fl:
            flags[(prv, city, area)][ballot] = fl
        if dept == '000' and li == '0000' and c6z:
            contest_agg[(prv, city, area, '000')][ballot] = votes
            continue
        if not c6z:
            key = (prv, city, area, dept, li, 'S' + c6.zfill(4))       # station in col6, li = village
        elif li != '0000':
            key = (prv, city, area, dept, li, 'agg')                    # li is the finest unit (village or town)
        else:
            key = (prv, city, area, dept, '0000', 'agg')                # dept-level total, no village
        units[key][ballot] = votes
    # Remove an aggregate unit when it is redundant with the finer levels present:
    # (a) a village total that duplicates its village's stations,
    # (b) a town total that equals the sum of the district's stations,
    # (c) in layouts with no stations, a town total present alongside its constituent
    #     village totals (keep the town total, drop the village level).
    drop = set()
    st_villages = {(k[0], k[1], k[2], k[3], k[4]) for k in units if k[5].startswith('S')}
    st_towns = defaultdict(lambda: defaultdict(int))
    town_totals = {}
    for k, v in units.items():
        if k[5].startswith('S'):
            for b, n in v.items():
                st_towns[k[:4]][b] += n
        elif k[4] == '0000':
            town_totals[k[:4]] = v
    for k, v in units.items():
        if k[5] != 'agg':
            continue
        if (k[0], k[1], k[2], k[3], k[4]) in st_villages:
            drop.add(k)                                        # (a) village total with stations present
        elif k[4] == '0000' and k[:4] in st_towns and dict(st_towns[k[:4]]) == dict(v):
            drop.add(k)                                        # (b) town total == its area's stations
        elif k[4] != '0000' and k[:4] in town_totals and k[:4] not in st_towns:
            drop.add(k)                                        # (c) village totals under a town total, no stations
    stations = {k: v for k, v in units.items() if k not in drop}
    return stations, contest_agg, flags


def cname(bases, prv, city, depth, code):
    """Resolve a place name at county (depth 2) or town/district (depth 4) level."""
    if code in ('000', '0000'):
        return ''
    for key in ((prv, city, '00', code), (prv, city, '00', code),
                (prv, '000', '00', code) if city != '000' else None,
                (prv, city, code, '000'), (prv, city, code, '0000')):
        if key and key in bases:
            return bases[key]
    return ''


def extract(entry):
    entry_id = entry['id']
    if entry['office'] in SKIP_OFFICE:
        return {'id': entry_id, 'skipped': True, 'office': entry['office']}
    cand_f, tks_f, parties, bases, reg, prof4 = load(entry)
    bases4 = {}
    for k, v in bases.items():
        bases4.setdefault(k[:4], v)
    units, contest_agg, flags = classify(tks_f)

    contests = []
    for (prv, city, area, dept), cands in reg.items():
        ballots = set(cands)
        national = prv == '00' and city == '000'

        def build(owner_prv, owner_city, area_scope, dept_scope, name, county_name, town_name,
                  *,
                  cands=cands, ballots=frozenset(cands), national=national,
                  office=entry['office'], category=entry['category'], title=entry['title'],
                  year=entry['year']):
            detail = []
            for (p, ci, ar, dp, vil, st), votes in units.items():
                if (p, ci) != (owner_prv, owner_city) or frozenset(votes) != ballots:
                    continue
                if dept_scope != '000' and dp != dept_scope:
                    continue
                if area_scope not in ('00', '000') and ar not in (area_scope, '00', '000'):
                    continue
                if not any(votes.values()):
                    continue
                village_is_town = vil == '0000' or vil == dp
                village_name = '' if village_is_town else (
                    bases.get((p, ci, '00', dp, vil), '') or bases.get((p, ci, ar, dp, vil), '')
                    or bases.get((p, ci, '00', dp, vil + '0'), ''))
                town_n = (bases4.get((p, ci, '00', dp), '') or bases4.get((p, ci, ar, dp), '')
                          or bases4.get((p, '000', '00', dp), '')
                          or (town_name if dp in ('000', '0000') else ''))
                detail.append({'area_code': ar, 'town_code': dp, 'town_name': town_n,
                               'village_code': '' if village_is_town else vil,
                               'village_name': village_name,
                               'station': st if st.startswith('S') else '合計',
                               'votes': dict(votes)})
            cagg = contest_agg.get((owner_prv, owner_city, area_scope, dept_scope)) or \
                   contest_agg.get((owner_prv, owner_city, area_scope, '000')) or \
                   contest_agg.get((owner_prv, owner_city, '00', dept_scope)) or {}
            if not cagg and area_scope in ('00', '000') and dept_scope == '000':
                # single-contest county (e.g. one-seat aboriginal/mayor race stored under its own area)
                keys = sorted({(k[2]) for k in contest_agg if k[0] == owner_prv and k[1] == owner_city})
                if len(keys) == 1:
                    k = next(k for k in contest_agg if k[0] == owner_prv and k[1] == owner_city)
                    if frozenset(contest_agg[k]) == ballots:
                        cagg = contest_agg[k]
            if not cagg and detail:
                acc = defaultdict(int)
                for d in detail:
                    for b, v in d['votes'].items():
                        acc[b] += v
                cagg = acc
            fl_for = flags.get((owner_prv, owner_city, area_scope)) or flags.get((owner_prv, owner_city, '00')) or {}
            contest_cands = [{'ballot': c['ballot'], 'name': c['name'], 'party': c['party'],
                              'votes': cagg.get(str(c['ballot'])) if cagg else None,
                              'flag': fl_for.get(str(c['ballot']))}
                             for c in sorted(cands.values(), key=lambda kv: kv['ballot'])]
            total = sum(x['votes'] for x in contest_cands if x['votes'] is not None)
            st_sum = sum(sum(d['votes'].values()) for d in detail)
            denom = prof4.get((owner_prv, owner_city, area_scope, '000')) or \
                    prof4.get((owner_prv, owner_city, area_scope, dept_scope)) or \
                    prof4.get((owner_prv, owner_city, '00', '000')) or prof4.get(('00', '000', '00', '000'))
            valid = denom['valid'] if denom else total
            ok = (st_sum == total) if (detail and total) else None
            level = '全國' if (owner_prv == '00' and city == '000') else ('縣市' if area_scope in ('00', '000') else '鄉鎮')
            contests.append({
                'year': year, 'office': office, 'category': category, 'title': title,
                'scope': [owner_prv, owner_city, area_scope, dept_scope],
                'national': national, 'name': name, 'county': county_name, 'town': town_name,
                'level': level,
                'valid_votes': valid, 'invalid_votes': denom and denom['invalid'],
                'cast': denom and denom['cast'], 'eligible': denom and denom['eligible'],
                'candidates': contest_cands, 'station_detail': detail,
                'station_sum': st_sum, 'station_reconciled': ok})

        if national:
            build('00', '000', '00', '000', '全國', '全國', '')
            counties = sorted({(p, ci) for (p, ci, ar, dp, vil, st), v in units.items()
                               if set(v) == ballots and p != '00'})
            for (p, ci) in counties:
                name = (bases4.get((p, ci, '00', '000'), '') or bases4.get((p, '000', '00', '000'), '')
                        or bases4.get((p, ci, '00', '0000'), ''))
                build(p, ci, '00', '000', name, name, '')
        else:
            county = (bases4.get((prv, city, '00', '000'), '') or bases4.get((prv, '000', '00', '000'), ''))
            town = (bases4.get((prv, city, '00', dept), '') or bases4.get((prv, city, dept, '000'), '')) if dept != '000' else ''
            sub = bases4.get((prv, city, area, dept), '') if area not in ('00', '000') else ''
            build(prv, city, area, dept, sub or county, county, town)

    st = sum(len(c['station_detail']) for c in contests)
    with (OUT / (entry_id + '.jsonl')).open('w', encoding='utf-8') as fh:
        for c in contests:
            fh.write(json.dumps(c, ensure_ascii=False) + '\n')
    failed = [c['scope'] for c in contests if c['station_reconciled'] is False]
    return {'id': entry_id, 'office': entry['office'], 'year': entry['year'],
            'contests': len(contests), 'stations': st,
            'unreconciled_count': len(failed), 'unreconciled_sample': failed[:3]}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((ROOT / 'dist/archive-catalog.json').read_text(encoding='utf-8'))
    # cand/prof supplements are already aggregated in the separate archive.
    entries = [e for e in catalog['entries'] if e['office'] not in SKIP_OFFICE and e.get('sourceFormat') != 'cand-prof-v1']
    from multiprocessing import Pool
    with Pool(8) as pool:
        results = pool.map(extract, entries)
    summary = {'batches': len(results),
               'contests': sum(r.get('contests', 0) for r in results),
               'stations': sum(r.get('stations', 0) for r in results),
               'unreconciled_total': sum(r.get('unreconciled_count', 0) for r in results),
               'unreconciled_batches': sorted(
                   [r for r in results if r.get('unreconciled_count')],
                   key=lambda r: -r['unreconciled_count'])[:15]}
    (ROOT / 'scripts' / '_work' / 'extract-summary.json').write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: summary[k] for k in ('batches', 'contests', 'stations', 'unreconciled_total')}))
    for r in summary['unreconciled_batches']:
        print('  UNRECONCILED', r['year'], r['office'], r['unreconciled_count'], r['unreconciled_sample'])


if __name__ == '__main__':
    main()
