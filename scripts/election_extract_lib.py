"""Reusable readers for CEC raw election CSVs (el*/rf*).

Handles UTF-8 / UTF-8-SIG / Big5 (cp950) sources, strips single-quote numeric
prefixes, and keeps polling-station (dept != 0000) granularity for elctks.
"""
import codecs, csv, re
from pathlib import Path

def read_rows(path):
    path = Path(path)
    with path.open('rb') as stream:
        sample = stream.read(8192)
    try:
        codecs.getincrementaldecoder('utf-8-sig')().decode(sample, final=False)
        encoding = 'utf-8-sig'
    except UnicodeDecodeError:
        encoding = 'cp950'
    out = []
    with path.open(encoding=encoding, newline='', errors='replace') as stream:
        for row in csv.reader(stream):
            if not row:
                continue
            out.append([_norm(v) for v in row])
    return out

def _norm(v):
    v = (v or '').strip()
    if len(v) > 1 and v[0] == "'" and v[1:].isdigit():
        v = v[1:]
    return v

def to_int(v):
    v = (v or '').strip().replace(',', '')
    if v in ('', '-', ' '):
        return None
    try:
        return int(v)
    except ValueError:
        try:
            return int(float(v))
        except ValueError:
            return None

def to_num(v):
    v = (v or '').strip().replace(',', '').replace('%', '')
    if v == '':
        return None
    try:
        return float(v)
    except ValueError:
        return None

def code(v, n):
    v = (v or '').strip()
    return str(to_int(v) if v.isdigit() else v).zfill(n)

def scope(row):
    """First five columns -> (prv, city, area, dept, li)."""
    return (code(row[0], 2), code(row[1], 3), code(row[2], 2), code(row[3], 3), code(row[4], 4))

def find(folder, prefix):
    folder = Path(folder)
    exact = folder / (prefix + '.csv')
    if exact.exists():
        return exact
    hits = sorted(folder.glob(prefix + '_*.csv'))
    return hits[0] if len(hits) == 1 else None
