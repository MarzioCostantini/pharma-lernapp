"""Attach mnemonic + explanation to each question and VERIFY script claims.

A tip counts as "aus dem Skript" only if its quote is really found in the script text; the source marker is
corrected to the place where the quote actually is. Otherwise it is shown as a Claude tip.
"""
import json, os, re, unicodedata
from collections import Counter

ROOT = os.getcwd()
stats = Counter()
_cache, _topic = {}, {}


def norm(s):
    s = unicodedata.normalize('NFKC', s or '').lower()
    s = re.sub(r'-\s*\n\s*', '', s)          # hyphenated line breaks
    s = re.sub(r'[„“”"\'’‚‘`´]', '', s)
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def blocks(topic):
    if topic in _topic:
        return _topic[topic]
    p = f'{ROOT}/build/scripts/{topic}.txt'
    res = []
    if os.path.exists(p):
        txt = open(p).read()
        # split into marker blocks; text before the first marker of a docx file = "Text" block
        for fm in re.finditer(r'######## DATEI: (.+?)(?: \(.*?\))?\n(.*?)(?=\n######## |\Z)', txt, re.S):
            fname, body = fm.group(1).strip(), fm.group(2)
            pieces = re.split(r'\n--- .+? · ((?:Seite|Bild) \d+)(?: \(Texterkennung\))? ---\n', '\n' + body)
            if pieces[0].strip():
                res.append((fname, None, norm(pieces[0])))
            for k in range(1, len(pieces), 2):
                res.append((fname, pieces[k], norm(pieces[k + 1])))
    _topic[topic] = res
    return res


def verify(topic, tip):
    """returns (origin, source)"""
    if tip.get('origin') != 'skript':
        src = tip.get('source') or 'Fachwissen'
        return 'claude', src
    q = norm(tip.get('quote', ''))
    if len(q.split()) < 3:
        return 'claude', 'Fachwissen'
    bl = blocks(topic)
    m = re.search(r'Skript:\s*(.+?),\s*((?:Seite|Bild)\s*\d+)', tip.get('source', ''))
    if m:
        f, loc = m.group(1).strip(), re.sub(r'\s+', ' ', m.group(2))
        for fn, l, t in bl:
            if fn == f and l == loc and q in t:
                return 'skript', f'Skript: {fn}, {loc}'
    for fn, l, t in bl:           # quote exists elsewhere → correct the location
        if q in t:
            return 'skript', f'Skript: {fn}' + (f', {l}' if l else '')
    return 'claude', 'Fachwissen'


def attach(cid, topic, si, num, item):
    p = f'{ROOT}/build/tips/{cid}.json'
    if not os.path.exists(p):
        return False
    d = _cache.setdefault(cid, json.load(open(p)))
    t = d.get(f'{si}|{num}')
    if not t or not t.get('explanation'):
        stats['missing'] += 1
        return False
    origin, source = verify(topic, t)
    if t.get('origin') == 'skript' and origin == 'claude':
        stats['skript→claude (Beleg nicht gefunden)'] += 1
    stats[origin] += 1
    item['explanation'] = t['explanation'].strip()
    item['explanationSource'] = source.replace('Internet:', 'Quelle:').strip()
    item['explanationOrigin'] = origin
    if t.get('mnemonic'):
        item['mnemonic'] = t['mnemonic'].strip()
    if t.get('conflict'):
        item['explanationConflict'] = True
    return True
