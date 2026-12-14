"""Verify exact coverage of Format.java. Run with Python 3.9+."""
from pathlib import Path
import bz2
import gzip
import lzma
import re
import sqlite3
import tarfile
import zipfile

root = Path(__file__).resolve().parents[1]
samples = root/'samples'
source = (root/'app/src/main/java/io/github/rirannda/milfile/Format.java').read_text(encoding='utf-8')
formats = re.findall(r'^    ([A-Z]+)\("[^"]+", 0x\w+, (.*?)\)[,;]', source, re.M | re.S)
expected = {ext: tag for tag, words in formats
            for ext in ''.join(re.findall(r'"([^"]*)"', words)).split()}
found = {}
for f in sorted(samples.glob('*/*')):
    if f.parent.name == 'licenses' or not f.is_file():
        continue
    ext = f.suffix.lower()[1:]
    assert ext in expected and ext not in found, f
    found[ext] = f
    assert f.stat().st_size > 0, f
    if ext in ('zip jar apk apks aab xapk war cbz docx docm pptx pptm xlsx xlsm '
               'odt ods odp epub ifczip stpz p2z sfz dwfx kmz xmind mxl npz idml').split():
        with zipfile.ZipFile(f) as archive:
            assert archive.namelist() and archive.testzip() is None, f
    if ext in ('tar','tgz','txz','tbz2'):
        with tarfile.open(f) as archive:
            assert archive.getnames(), f
    if ext in ('doc','xls','ppt','ipt'):
        assert f.read_bytes().startswith(bytes.fromhex('D0CF11E0A1B11AE1')), f
    if ext in ('gz','gzip','svgz','bz2','xz'):
        assert {'xz':lzma,'bz2':bz2}.get(ext,gzip).decompress(f.read_bytes()), f
    if expected[ext] == 'DATABASE':
        with sqlite3.connect(f.as_uri()+'?mode=ro',uri=True) as db:
            assert db.execute('PRAGMA quick_check').fetchone() == ('ok',), f
    if expected[ext] in ('TEXT','HTML','TABLE','MARKDOWN','TYPST'):
        assert f.read_text(encoding='utf-8').strip(), f
assert expected.keys() == found.keys(), sorted(expected.keys()-found.keys())
assert expected, 'Format.java could not be read'
print(f'{len(found)} / {len(expected)} extensions covered')
