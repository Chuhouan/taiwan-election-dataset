"""Export township-level historical elections for the main explorer dropdown.

Reads the raw CEC CSVs for the 16 historical contests (president 1996-2020,
county mayor 2014/2018/2022, legislator party-list 2008-2024) and aggregates
candidate votes and denominators down to the township level, mapping each era's
town to the modern boundary code so it renders on the same map as 2024.

Mapping: county name follows docs/history-county-crosswalk.json lineage
(臺北縣→新北市, 桃園縣→桃園市, 臺中/臺南/高雄 縣→市). Within the mapped county we
match by town name with the 鄉/鎮/市/區 suffix stripped (so 淡水鎮→淡水區). Any
town that cannot be resolved unambiguously is reported, never silently dropped.

Output: dist/elections-history.json at county + town granularity, keyed
(county/towncode) plus the county totals (county/000) and national (00000/000).
Each record: {county,district,town,name,candidates,valid,invalid,cast,eligible,
total,turnout,margin}. Invalid/cast/eligible are summed from elprof leaf rows;
valid is the authoritative sum of candidate votes. Misses are omitted.
"""
import hashlib
import json
import re
import sys
from collections import defaultdict
from archive_supplements import read_batch, rows as supplemental_rows
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
RAW = ROOT.parent / 'votedata' / 'votedata' / 'voteData'
sys.path.insert(0, str(ROOT / 'scripts'))
from election_extract_lib import read_rows, scope, to_int, find  # noqa: E402

def verify_taitung_sources(conflicts):
    """Pin the reviewed per-town discrepancies, even if their totals cancel."""
    payload = json.dumps(sorted(conflicts, key=lambda row: row['source']),
                         sort_keys=True, separators=(',', ':'))
    if hashlib.sha256(payload.encode()).hexdigest() != (
        '47f4f61a133c2e1a8e192a550c86d49586ab68384e631cfcfce7dbf77c01ebff'
    ):
        raise ValueError('2004 Taitung exception records changed, review the sources')


# election_id -> (year, kind, pres, office_label, [source directories])
# Mayor races are split across 直轄市長 (metros) + 縣市長 (counties) files, merged here.
TARGETS = [
    ('president_1996', 1996, 'president', True, '總統副總統', ['9任總統']),
    ('president_2000', 2000, 'president', True, '總統副總統', ['2000年10任總統']),
    ('president_2004', 2004, 'president', True, '總統副總統', ['2004   11任總統']),
    ('president_2008', 2008, 'president', True, '總統副總統', ['2008 12任總統']),
    ('president_2012', 2012, 'president', True, '總統副總統', ['20120114-總統及立委/總統']),
    ('president_2016', 2016, 'president', True, '總統副總統', ['2016總統立委/總統']),
    ('president_2020', 2020, 'president', True, '總統副總統', ['2020總統立委/總統']),
    ('mayor_2014', 2014, 'mayor', False, '縣市長',
     ['2014-103年地方公職人員選舉/直轄市市長', '2014-103年地方公職人員選舉/縣市市長']),
    ('mayor_2018', 2018, 'mayor', False, '縣市長',
     ['2018-107年地方公職人員選舉/直轄市市長', '2018-107年地方公職人員選舉/縣市市長']),
    ('mayor_2022', 2022, 'mayor', False, '縣市長',
     ['2022-111年地方公職人員選舉/C1/prv', '2022-111年地方公職人員選舉/C1/city']),
    ('partylist_2008', 2008, 'partylist', False, '立委政黨票', ['2008立委/不分區政黨']),
    ('partylist_2012', 2012, 'partylist', False, '立委政黨票', ['20120114-總統及立委/不分區政黨']),
    ('partylist_2016', 2016, 'partylist', False, '立委政黨票', ['2016總統立委/不分區政黨']),
    ('partylist_2020', 2020, 'partylist', False, '立委政黨票', ['2020總統立委/不分區政黨']),
    ('partylist_2024', 2024, 'partylist', False, '立委政黨票', ['2024總統立委/不分區政黨']),
]

PARTY_ALIAS = {
    '民主進步黨': '民進黨', '中國國民黨': '國民黨', '台灣民眾黨': '民眾黨',
    '臺灣民眾黨': '民眾黨', '無黨籍及未經政黨推薦': '無黨籍', '連署': '無黨籍',
}
LINEAGE = {'臺北縣': '新北市', '桃園縣': '桃園市', '臺中縣': '臺中市',
           '臺南縣': '臺南市', '高雄縣': '高雄市'}
# Documented town-level merges/renames: (modern county, historical town) -> modern town.
# 臺南市中區 + 西區 merged into 中西區 in 2004 (before that year they are separate).
TOWN_LINEAGE = {
    ('臺南市', '中區'): '中西區',
    ('臺南市', '西區'): '中西區',
}


def party(name):
    return PARTY_ALIAS.get(name, name)


def stem(n):
    return re.sub(r'(鄉|鎮|市|區)$', '', n or '')


def load_topology():
    t = json.loads((DIST / 'towns-lod0.json').read_text(encoding='utf-8'))
    geoms = t['objects']['towns']['geometries']
    idx = defaultdict(dict)      # modern county -> {stem: (key, towncode, name)}
    county_code = {}
    for g in geoms:
        p = g['properties']
        code = p['COUNTYCODE'] + '/' + p['TOWNCODE'][5:]
        idx[p['COUNTYNAME']][stem(p['TOWNNAME'])] = (code, p['TOWNCODE'][5:], p['TOWNNAME'])
        county_code[p['COUNTYNAME']] = p['COUNTYCODE']
    return idx, county_code


def county_lookup(idx, cname):
    """Resolve a (possibly historical, 臺/台 variant) county name to its modern key."""
    for cand in (LINEAGE.get(cname, cname), cname):
        for v in (cand, cand.replace('臺', '台'), cand.replace('台', '臺')):
            if v in idx:
                return v
    return None


def read_party_names(paty_f):
    out = {}
    if paty_f:
        for r in read_rows(paty_f):
            if len(r) >= 2:
                out[r[0]] = r[1]
    return out


def read_candidates(cand_f, paty, is_partylist, is_national):
    """Return {ballot: {name, party}} for the election, keyed by county.

    National offices (president, party-list) list candidates once at (00,000) so one
    global register suffices. Single-member offices (mayor) reuse ballot numbers 1..n
    per county with different people, so each (prv,city) gets its own register.
    """
    reg = {}
    for r in read_rows(cand_f):
        if len(r) < 8:
            continue
        if len(r) > 15 and r[15].strip() == 'Y':
            continue
        p, ci = scope(r)[0], scope(r)[1]
        ballot = str(to_int(r[5]))
        key = '__global__' if is_national else (p, ci)
        if is_partylist:
            reg.setdefault(key, {})[ballot] = {'ballot': int(ballot), 'name': r[6], 'party': r[6]}
        else:
            reg.setdefault(key, {})[ballot] = {'ballot': int(ballot), 'name': r[6],
                                               'party': paty.get(r[7], r[7])}
    return reg


def cand_for(cands, is_national, p, ci):
    """Ballot->info register applicable to a county (or the global one for national)."""
    if is_national:
        return cands.get('__global__', {})
    return cands.get((p, ci)) or cands.get('__global__') or {}


def extract(directory, office, is_partylist, is_national, conflicts):
    folder = RAW / directory
    cand_f = find(folder, 'elcand')
    prof_f = find(folder, 'elprof')
    tks_f = find(folder, 'elctks')
    paty_f = find(folder, 'elpaty')
    if not (cand_f and prof_f and tks_f):
        raise FileNotFoundError(f'missing CEC files in {folder}')
    paty = read_party_names(paty_f)
    cands = read_candidates(cand_f, paty, is_partylist, is_national)

    # CEC elctks nests three levels under one town: polling-station rows
    # (col5 != 0), village-aggregate rows (col5 == 0, col4 != 0000) and the
    # town-aggregate row (col5 == 0, col4 == 0000). Summing all three triple-counts.
    # Keep only the deepest level present for each town: stations if any, else
    # village rows, else the town row.
    station_rows = defaultdict(int)
    village_rows = defaultdict(int)
    town_rows = defaultdict(int)
    has_station = defaultdict(bool)
    has_village = defaultdict(bool)
    for r in read_rows(tks_f):
        p, ci, ar, dp, li = scope(r)
        if len(r) < 8:
            continue
        ballot = str(to_int(r[6]))
        vt = to_int(r[7])
        if ballot not in cand_for(cands, is_national, p, ci) or vt is None:
            continue
        lvl = (p, ci, ar, dp)
        if r[5].strip('0 ') != '':
            station_rows[(lvl, ballot)] += vt
            has_station[lvl] = True
        elif li.strip('0 ') != '':
            village_rows[(lvl, ballot)] += vt
            has_village[lvl] = True
        else:
            town_rows[(lvl, ballot)] += vt
    votes = defaultdict(lambda: defaultdict(int))
    for lvl in set(has_station) | set(has_village):
        lvl_votes = defaultdict(int)
        for (k, b), v in (station_rows.items() if has_station[lvl] else village_rows.items()):
            if k == lvl:
                lvl_votes[b] += v
        votes[lvl] = lvl_votes
    for (lvl, b), v in town_rows.items():
        if lvl not in has_station and lvl not in has_village:
            votes[lvl][b] += v

    # denominators: elprof also nests station / village / town aggregate rows, so pick
    # the deepest level per town the same way we did for votes, to avoid triple counting.
    st_p = defaultdict(lambda: defaultdict(int))
    vi_p = defaultdict(lambda: defaultdict(int))
    to_p = defaultdict(lambda: defaultdict(int))
    for r in read_rows(prof_f):
        p, ci, ar, dp, li = scope(r)
        if (p, ci) == ('00', '000'):
            continue
        lvl = (p, ci, ar, dp)
        if r[5].strip('0 ') != '':
            bucket = st_p[lvl]
        elif li.strip('0 ') != '':
            bucket = vi_p[lvl]
        else:
            bucket = to_p[lvl]
        bucket['invalid'] += to_int(r[7]) or 0
        bucket['cast'] += to_int(r[8]) or 0
        bucket['eligible'] += to_int(r[9]) or 0
    prof = {}
    for lvl in set(st_p) | set(vi_p) | set(to_p):
        prof[lvl] = dict(st_p[lvl] if lvl in st_p else (vi_p[lvl] if lvl in vi_p else to_p[lvl]))

    # Compare independent town and village subtotals before accepting a station roll-up.
    # Preserve the disagreement. Never redistribute a residual between towns.
    if directory == '2004   11任總統':
        for lvl, station in list(votes.items()):
            if lvl[:2] != ('03', '014') or lvl[3] == '000':
                continue
            town = {b: town_rows[lvl, b] for b in station}
            village = {b: village_rows[lvl, b] for b in station}
            profile = prof[lvl]
            if (town != village or sum(town.values()) + profile['invalid'] != profile['cast']):
                raise ValueError(f'Unverified town totals {directory} {lvl}')
            if station != town:
                conflicts.append(dict(source=list(lvl), station=dict(station), town=town,
                                      village=village, resolution='town_verified_by_village_and_profile'))
                votes[lvl] = town
        if len(conflicts) != 15 or any(sum(x['station'][b]-x['town'][b] for x in conflicts) != 0
                                      for b in ('1','2')):
            raise ValueError('2004 Taitung station crosswalk changed, review original records')
        verify_taitung_sources(conflicts)
    return cands, votes, prof


def aggregate_national_by_name(final_table, valid, invalid, cast, eligible):
    """National row for single-member races: candidates differ per county, so sum
    votes by (name, party) rather than by ballot number."""
    acc = {}
    for key, rec in final_table.items():
        # town-level rows only; county /000 rows repeat the same votes
        if key.endswith('/000') or key == '00000/000':
            continue
        for c in rec['candidates']:
            k = (c['name'], c['party'])
            a = acc.setdefault(k, {'name': c['name'], 'party': c['party'], 'votes': 0})
            a['votes'] += c['votes']
    cands = sorted(acc.values(), key=lambda x: -x['votes'])
    for c in cands:
        c['share'] = round(c['votes'] / valid * 100, 2) if valid else 0
        c['elected'] = False
        c['number'] = ''
    margin = round((cands[0]['votes'] - cands[1]['votes']) / valid * 100, 2) if len(cands) > 1 and valid else 0
    return {'county': '00000', 'district': '00', 'town': '000', 'name': '全國',
            'candidates': cands, 'valid': valid, 'invalid': invalid, 'cast': cast,
            'eligible': eligible, 'total': valid,
            'turnout': round(cast / eligible * 100, 2) if eligible else None, 'margin': margin}


def main():
    idx, county_code = load_topology()
    result = {}

    for eid, year, kind, pres, label, dirs in TARGETS:
        merged_votes = defaultdict(lambda: defaultdict(int))
        merged_prof = {}
        conflicts = []
        cands = None
        names = {}
        town_by_pcdp = {}
        is_national = kind in ('president', 'partylist')
        for directory in dirs:
            c, votes, prof = extract(directory, label, kind == 'partylist', is_national, conflicts)
            if cands is None:
                cands = {}
            for key, reg in c.items():
                cands.setdefault(key, {}).update(reg)
            for lvl, bv in votes.items():
                for b, v in bv.items():
                    merged_votes[lvl][b] += v
            for lvl, pr in prof.items():
                agg = merged_prof.setdefault(lvl, {'invalid': 0, 'cast': 0, 'eligible': 0})
                for k in ('invalid', 'cast', 'eligible'):
                    agg[k] += pr.get(k, 0)
            # names from this directory's elbase
            base_f = find(RAW / directory, 'elbase')
            if base_f:
                for r in read_rows(base_f):
                    if len(r) < 6:
                        continue
                    p, ci, ar, dp, li = scope(r)
                    if dp in ('000', '0000') and ar in ('00', '000'):
                        names.setdefault((p, ci), r[5])
                    elif dp not in ('000', '0000') and li in ('0000', '000'):
                        names.setdefault((p, ci, ar, dp), r[5])
                        town_by_pcdp.setdefault((p, ci, dp), r[5])
        result[eid] = (year, kind, pres, cands, merged_votes, merged_prof, names, town_by_pcdp, conflicts)

    out = {'elections': {}, 'unresolved': []}
    for eid, (year, kind, pres, cands, votes, prof, names, town_by_pcdp, conflicts) in result.items():
        table = {}
        county_acc = defaultdict(lambda: {'votes': defaultdict(int), 'invalid': 0,
                                          'cast': 0, 'eligible': 0})
        unresolved_here = []
        # Which counties report town-level rows? For those we must ignore the
        # county-total row (dept 000) or the national sum double-counts.
        has_town = defaultdict(bool)
        for (p, ci, ar, dp) in votes:
            if dp not in ('000', '0000'):
                has_town[(p, ci)] = True

        for (p, ci, ar, dp), cand_votes in votes.items():
            total = sum(cand_votes.values())
            if total == 0 or (p, ci) == ('00', '000'):
                continue
            cname = names.get((p, ci))
            if not cname:
                unresolved_here.append({'code': [p, ci, ar, dp], 'reason': 'no county name'})
                continue
            modern_county = county_lookup(idx, cname)
            if modern_county is None:
                unresolved_here.append({'county': cname, 'town': None, 'reason': 'county not mapped'})
                continue
            cc = county_code[modern_county]
            # denominator
            pr = prof.get((p, ci, ar, dp), {'invalid': 0, 'cast': 0, 'eligible': 0})
            valid = total
            # town-level: only when a dept is present; national office rows span area=00,dept=000 per county
            is_town_row = dp not in ('000', '0000')
            if is_town_row:
                tname = town_by_pcdp.get((p, ci, dp)) or names.get((p, ci, ar, dp))
                # documented historical merge/rename takes priority over raw name match
                merged = TOWN_LINEAGE.get((modern_county, tname))
                lookup_name = merged or tname
                hit = None
                if lookup_name:
                    for tn in (lookup_name, lookup_name.replace('臺', '台'), lookup_name.replace('台', '臺')):
                        hit = idx[modern_county].get(stem(tn))
                        if hit:
                            break
                if hit is None:
                    unresolved_here.append({'county': cname, 'town': tname, 'reason': 'town not matched'})
                    # still count toward the county/national total so aggregates stay exact
                    ca = county_acc[(cc, modern_county)]
                    for b, v in cand_votes.items():
                        ca['votes'][b] += v
                    ca['invalid'] += pr['invalid']
                    ca['cast'] += pr['cast']
                    ca['eligible'] += pr['eligible']
                    continue
                tkey, tcode, _ = hit
                rec = table.get(tkey)
                if rec is None:
                    rec = {'county': cc, 'district': '00', 'town': tcode, 'name': TOWN_LINEAGE.get((modern_county, tname), tname),
                           'votes': defaultdict(int), 'valid': 0, 'invalid': 0, 'cast': 0, 'eligible': 0}
                    table[tkey] = rec
                for b, v in cand_votes.items():
                    rec['votes'][b] += v
                rec['valid'] += valid
                rec['invalid'] += pr['invalid']
                rec['cast'] += pr['cast']
                rec['eligible'] += pr['eligible']
            elif has_town[(p, ci)]:
                # county-total row while town rows exist -> skip (avoid double count)
                continue
            # accumulate county/national only from the finest rows available
            ca = county_acc[(cc, modern_county)]
            for b, v in cand_votes.items():
                ca['votes'][b] += v
            ca['invalid'] += pr['invalid']
            ca['cast'] += pr['cast']
            ca['eligible'] += pr['eligible']

        # finalize town records + county records + national
        is_national_office = kind in ('president', 'partylist')

        def reg_for(cc):
            if is_national_office:
                return cands.get('__global__', {})
            # find the (prv,city) whose modern county code matches cc
            for (p, ci) in county_reg_key.get(cc, []):
                reg = cands.get((p, ci))
                if reg:
                    return reg
            return cands.get('__global__', {})

        def finish_rec(cc, tcode, name, votes_d, valid, invalid, cast, eligible, reg):
            if eid == 'partylist_2008' and not eligible and not cast:
                invalid = cast = eligible = None
            cand_list = []
            for b, c in reg.items():
                cv = votes_d.get(b, 0) if isinstance(votes_d, dict) else 0
                cand_list.append({'name': c['name'], 'number': str(b), 'party': party(c['party']),
                                  'votes': cv, 'elected': False})
            cand_list.sort(key=lambda x: -x['votes'])
            for c in cand_list:
                c['share'] = round(c['votes'] / valid * 100, 2) if valid else 0
            margin = round((cand_list[0]['votes'] - cand_list[1]['votes']) / valid * 100, 2) if len(cand_list) > 1 and valid else 0
            return {'county': cc, 'district': '00', 'town': tcode, 'name': name,
                    'candidates': cand_list, 'valid': valid, 'invalid': invalid,
                    'cast': cast, 'eligible': eligible, 'total': valid,
                    'turnout': round(cast / eligible * 100, 2) if eligible else None,
                    'margin': margin}

        # map modern county code -> list of (prv,city) so we can pick the right register
        county_reg_key = defaultdict(list)
        for key in names:
            if len(key) != 2:
                continue
            p, ci = key
            cn = names[key]
            mc = county_lookup(idx, cn)
            if mc is not None:
                county_reg_key[county_code[mc]].append((p, ci))

        final_table = {}
        for tkey, rec in table.items():
            final_table[tkey] = finish_rec(rec['county'], rec['town'], rec['name'],
                                           rec['votes'], rec['valid'], rec['invalid'],
                                           rec['cast'], rec['eligible'], reg_for(rec['county']))
        # county aggregates
        nat_votes = defaultdict(int)
        nat_valid = nat_invalid = nat_cast = nat_eligible = 0
        for (cc, cname), ca in county_acc.items():
            valid = sum(ca['votes'].values())
            final_table[f'{cc}/000'] = finish_rec(cc, '000', cname, ca['votes'], valid,
                                                  ca['invalid'], ca['cast'], ca['eligible'], reg_for(cc))
            for b, v in ca['votes'].items():
                nat_votes[b] += v
            nat_valid += valid
            nat_invalid += ca['invalid']
            nat_cast += ca['cast']
            nat_eligible += ca['eligible']
        if eid == 'mayor_2022':
            folder = RAW.parent / '2022年_嘉義市長重行選舉'
            archive = read_batch(folder)
            contest = archive['contests'][0]
            candidates = {str(c['ballot']): c for c in contest['candidates']}
            winner = contest['officialResult']['elected_names'][0]
            size = len(candidates)
            town_counts = defaultdict(lambda: [0] * (size + 7))
            for row in supplemental_rows(folder / 'prof.csv')[1:]:
                values = [int(v.replace(',', '')) for v in row[3:size+10]]
                town_counts[row[0]] = [a+b for a,b in zip(town_counts[row[0]],values)]
            assert set(town_counts) == {'東區','西區'}
            city_counts = [sum(v) for v in zip(*town_counts.values())]
            for place, values in [*town_counts.items(), ('嘉義市',city_counts)]:
                code = {'東區':'010','西區':'020','嘉義市':'000'}[place]
                valid, invalid, cast, _, _, _, eligible = values[size:]
                votes = {str(i+1): value for i,value in enumerate(values[:size])}
                key = '10020/' + code
                assert key not in final_table
                row = finish_rec('10020',code,place,votes,valid,invalid,cast,eligible,candidates)
                for candidate in row['candidates']:
                    candidate['elected'] = candidate['name'] == winner
                row.update(voteDate='2022-12-18',source=contest['officialResult']['source'])
                final_table[key] = row
            city = final_table['10020/000']
            assert city['valid'] == contest['validVotes'] and city['cast'] == contest['cast']
            nat_valid += city['valid']
            nat_invalid += city['invalid']
            nat_cast += city['cast']
            nat_eligible += city['eligible']
        # national row: for national offices one register; for mayor races aggregate by name
        if is_national_office:
            nat_final = finish_rec('00000', '000', '全國', nat_votes, nat_valid,
                                   nat_invalid, nat_cast, nat_eligible, cands.get('__global__', {}))
        else:
            nat_final = aggregate_national_by_name(final_table, nat_valid, nat_invalid,
                                                    nat_cast, nat_eligible)
        final_table['00000/000'] = nat_final
        title = {'president': '總統副總統', 'mayor': '縣市長', 'partylist': '立委政黨票'}[kind]
        town_valid = sum(v['valid'] for k, v in final_table.items()
                         if not k.endswith('/000') and k != '00000/000')
        county_valid = sum(v['valid'] for k, v in final_table.items()
                           if k.endswith('/000') and k != '00000/000')
        out['elections'][eid] = {
            'year': int(year), 'title': title, 'pres': pres, 'level': 'town',
            'records': dict(sorted(final_table.items())),
        }
        if conflicts:
            out['elections'][eid]['sourceConflicts'] = conflicts
        if eid == 'partylist_2008':
            out['elections'][eid]['missingFields'] = ['eligible', 'cast', 'invalid', 'turnout']
        for key, row in final_table.items():
            if row['eligible'] is not None and not (row['valid'] + row['invalid'] == row['cast'] <= row['eligible']):
                raise ValueError(f'Vote balance failed {eid} {key}')
        out.setdefault('reconcile', []).append({
            'election': eid, 'nationalValid': nat_final['valid'],
            'countyValidSum': county_valid, 'townValidSum': town_valid,
            'candidateSum': sum(c['votes'] for c in nat_final['candidates']),
            'reconciled': (nat_final['valid'] == county_valid
                           and sum(c['votes'] for c in nat_final['candidates']) == nat_final['valid']),
            'unresolved': len(unresolved_here)})
        if unresolved_here:
            out['unresolved'].append({'election': eid, 'items': unresolved_here[:50],
                                      'count': len(unresolved_here)})

    (DIST / 'elections-history.json').write_text(
        json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'wrote dist/elections-history.json: {len(out["elections"])} elections')
    for eid in sorted(out['elections']):
        e = out['elections'][eid]
        towns = sum(1 for k in e['records'] if not k.endswith('/000') and k != '00000/000')
        print(f'  {eid}: {towns} towns, {len(e["records"])} records, national valid={e["records"]["00000/000"]["valid"]}')
    if out['unresolved']:
        print('UNRESOLVED:', json.dumps(out['unresolved'], ensure_ascii=False)[:2000])


if __name__ == '__main__':
    main()
