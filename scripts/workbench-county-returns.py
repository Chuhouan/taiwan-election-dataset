"""Publish original county aggregates for province-wide and island-wide ballots."""
import hashlib
import json
from collections import defaultdict

from archive import ROOT, SOURCE, file_for, number, rows, scope, zero


def county_returns(entry):
    source = entry['sources'][0]
    folder = SOURCE / source['directory']
    files = {key: file_for(folder, key) for key in ('elbase', 'elctks', 'elprof')}
    for key, path in files.items():
        assert hashlib.sha256(path.read_bytes()).hexdigest() == source['sha256'][key], path
    official = json.loads((ROOT / 'dist/archive' / (entry['id'] + '.json')).read_bytes())['contests'][0]
    candidates = {candidate['ballot']: candidate for candidate in official['candidates']}
    names = {scope(row)[:2]: row[5].replace('台', '臺') for row in rows(files['elbase']) if scope(row)[3:] == ('000', '0000') and row[5].endswith(('縣', '市'))}
    votes = defaultdict(dict)
    profiles = defaultdict(set)
    for row in rows(files['elctks']):
        key = scope(row)
        if key[:2] not in names or key[3:] != ('000', '0000') or not zero(row[5]):
            continue
        votes[key][number(row[6])] = number(row[7])
    for row in rows(files['elprof']):
        key = scope(row)
        if key[3:] == ('000', '0000') and zero(row[5]):
            profiles[key[:2]].add(tuple(map(number, row[6:10])))

    counties = {}
    for key, result in votes.items():
        if set(result) != set(candidates):
            continue
        name = names[key[:2]]
        total = sum(result.values())
        valid_profiles = [profile for profile in profiles[key[:2]] if profile[0] == total and profile[0]+profile[1] == profile[2] <= profile[3]]
        county = dict(name=name, votes=[result[n] for n in candidates])
        if len(valid_profiles) == 1:
            _, invalid, cast, eligible = valid_profiles[0]
            county.update(invalid=invalid, cast=cast, eligible=eligible)
        assert name not in counties or counties[name] == county, (entry['title'], name)
        counties[name] = county
    assert counties and all(sum(unit['votes'][i] for unit in counties.values()) == c['votes'] for i, c in enumerate(candidates.values())), (
        entry['title'], list(counties), [sum(unit['votes'][i] for unit in counties.values()) - c['votes'] for i,c in enumerate(candidates.values())])
    return list(counties.values())


if __name__ == '__main__':
    catalog = json.loads((ROOT / 'dist/archive-catalog.json').read_bytes())['entries']
    result = {e['id']: county_returns(e) for e in catalog if e['office'] in ('總統副總統', '立委（政黨票）', '臺灣省長', '國大代表（政黨票）')}
    (ROOT / 'public/workbench-county-returns.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'))+'\n', 'utf8')
    print('County aggregates verified:', len(result), sum(map(len, result.values())))
