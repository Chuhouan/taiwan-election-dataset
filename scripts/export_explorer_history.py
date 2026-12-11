"""Export county-level historical elections for the main explorer dropdown.

Reads dist/history-counties.json (president 1996-2024), history-mayors.json
(2014/2018/2022), history-party-list.json (2008-2024) and writes one file
dist/elections-history.json of explorer-compatible record tables, keyed by
election id, at the county level (key "county/000"), matching data.json.

Each record: {county, district:"00", town:"000", name, candidates:[{name,number,
party,votes,share,elected}], valid, invalid, cast, eligible, total, turnout,
margin}. Misses (e.g. 2022 嘉義市) are omitted, never zero-filled.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'

def read(name):
    return json.loads((DIST / name).read_text(encoding='utf-8'))

# The explorer colors parties by the short names used in data.json (民進黨/國民黨/…);
# historical sources use full names, so normalise them to match.
PARTY_ALIAS = {
    '民主進步黨': '民進黨',
    '中國國民黨': '國民黨',
    '台灣民眾黨': '民眾黨',
    '臺灣民眾黨': '民眾黨',
    '無黨籍及未經政黨推薦': '無黨籍',
    '連署': '無黨籍',
}

def party(name):
    return PARTY_ALIAS.get(name, name)

def norm_candidates(units_entry):
    out = []
    for i, c in enumerate(units_entry['candidates']):
        out.append({
            'name': c['name'],
            'number': c.get('number', str(i + 1)),
            'party': party(c.get('party', '')),
            'votes': c['votes'],
            'share': round(c['share'], 2),
            'elected': bool(c.get('elected', False)),
        })
    return out

def record(county_code, name, u, invalid=None):
    valid = u['validVotes']
    return {
        'county': county_code, 'district': '00', 'town': '000', 'name': name,
        'candidates': norm_candidates(u),
        'valid': valid, 'invalid': invalid if invalid is not None else 0,
        'cast': u['cast'], 'eligible': u['eligible'], 'total': valid,
        'turnout': round(u.get('turnout', u['cast'] / u['eligible'] * 100 if u['eligible'] else 0), 2),
        'margin': round(u.get('margin', 0), 2),
        'originalUnits': u.get('originalUnits', {}),
    }

def national_record(table):
    """Aggregate county rows into a nationwide 00000/000 row so the explorer's
    default rec() (which falls back to 00000/000) finds a national total."""
    valid = cast = eligible = 0
    cand = {}
    for r in table.values():
        valid += r['valid']; cast += r['cast']; eligible += r['eligible']
        for c in r['candidates']:
            k = (c['name'], c['party'], c.get('number', ''))
            acc = cand.setdefault(k, {'name': c['name'], 'number': c.get('number', ''), 'party': party(c['party']),
                                      'votes': 0, 'elected': False})
            acc['votes'] += c['votes']
            acc['elected'] = acc['elected'] or c.get('elected', False)
    cands = []
    for c in cand.values():
        c['share'] = round(c['votes'] / valid * 100, 2) if valid else 0
        cands.append(c)
    cands.sort(key=lambda c: -c['votes'])
    margin = round((cands[0]['votes'] - cands[1]['votes']) / valid * 100, 2) if len(cands) > 1 and valid else 0
    return {
        'county': '00000', 'district': '00', 'town': '000', 'name': '全國',
        'candidates': cands, 'valid': valid, 'invalid': 0, 'cast': cast, 'eligible': eligible,
        'total': valid, 'turnout': round(cast / eligible * 100, 2) if eligible else 0, 'margin': margin,
    }

def main():
    countries = read('history-counties.json')['counties']
    result = {'elections': {}}

    # --- president (history-counties for counties + history.json for the official national row)
    hc = read('history-counties.json')
    hnat = {int(x['year']): x for x in read('history.json')['elections']}
    for e in hc['elections']:
        id_ = f"president_{e['year']}"
        table = {}
        for code, u in e['units'].items():
            if not u.get('available', True):
                continue
            table[f'{code}/000'] = record(code, countries.get(code, u['name']), u)
        nat = hnat.get(int(e['year']))
        if nat:
            table['00000/000'] = {
                'county': '00000', 'district': '00', 'town': '000', 'name': '全國',
                'candidates': [{'name': c['name'], 'number': str(i + 1), 'party': party(c['party']),
                                'votes': c['votes'], 'share': round(c['share'], 2),
                                'elected': bool(c.get('elected'))} for i, c in enumerate(nat['candidates'])],
                'valid': nat['validVotes'], 'invalid': 0, 'cast': nat['cast'], 'eligible': nat['eligible'],
                'total': nat['validVotes'], 'turnout': round(nat['turnout'], 2), 'margin': round(nat['margin'], 2)}
        else:
            table['00000/000'] = national_record(table)
        result['elections'][id_] = {
            'year': int(e['year']), 'title': '總統副總統', 'pres': True, 'level': 'county',
            'records': table}

    # --- mayors (history-mayors)
    hm = read('history-mayors.json')
    for e in hm['elections']:
        id_ = f"mayor_{e['year']}"
        table = {}
        for code, u in e['units'].items():
            if not u.get('available', False):
                continue
            table[f'{code}/000'] = record(code, countries.get(code, u['name']), u)
        table['00000/000'] = national_record(table)
        result['elections'][id_] = {
            'year': int(e['year']), 'title': '縣市長', 'pres': False, 'level': 'county',
            'records': table}

    # --- party list (history-party-list)
    hp = read('history-party-list.json')
    for e in hp['elections']:
        id_ = f"partylist_{e['year']}"
        table = {}
        for code, u in e['units'].items():
            if not u.get('available', True):
                continue
            table[f'{code}/000'] = record(code, countries.get(code, u['name']), u)
        table['00000/000'] = national_record(table)
        result['elections'][id_] = {
            'year': int(e['year']), 'title': '立委政黨票', 'pres': False, 'level': 'county',
            'records': table}

    (DIST / 'elections-history.json').write_text(
        json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    ids = sorted(result['elections'])
    print(f'wrote dist/elections-history.json: {len(ids)} elections')
    for i in ids:
        print(' ', i, len(result['elections'][i]['records']), 'counties')

if __name__ == '__main__':
    main()
