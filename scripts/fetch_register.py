"""Recover the register's machine-readable inputs. Requires Python 3.11+,
requests, PyMuPDF 1.27.2.3, xlrd, openpyxl, beautifulsoup4.
Run before build_register.py. The original archive remains local-first.
CEC list snapshots can change; never silently mix revisions.
"""
import hashlib
import json
from pathlib import Path
import time
import unicodedata

import fitz
import requests

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.scratch/cec87'
manifest = json.loads((ROOT/'scripts/register-sources.json').read_bytes())
client = requests.Session()


def fetch(key, url, digest):
    path = (CACHE / key).resolve()
    if not path.is_relative_to(CACHE.resolve()):
        raise ValueError(key)
    if path.exists():
        data = path.read_bytes()
    else:
        time.sleep(0.4)
        response = client.get(url, timeout=45)
        response.raise_for_status()
        data = response.content
        if key.startswith("web/"):
            data = json.dumps(response.json()["data"], ensure_ascii=False).encode()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Source changed. Review before updating {key}: {url}")
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return path


if __name__ == "__main__":
    for key, (url, digest) in manifest['files'].items():
        fetch(key, url, digest)
    for stem, digest in manifest['pdf'].items():
        doc = fetch(f'notices/{stem}.pdf', f'https://web.cec.gov.tw/api/file/{stem}.pdf', digest)
        with fitz.open(doc) as pdf:
            text = unicodedata.normalize('NFKC', '\n'.join(page.get_text() for page in pdf))
        doc.with_suffix('.txt').write_text(text, 'utf8')
    print('Verified register inputs:', len(manifest['files']), 'files and', len(manifest['pdf']), 'PDFs')
