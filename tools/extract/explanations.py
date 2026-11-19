"""Attach explanations to questions and make their source labels honest.

A "Skript … S. N" citation is kept only if the cited page really shares distinctive words with the explanation;
otherwise the best-matching script page is searched; if none matches well, the label says it is not backed by the script.
"""
import json, os, re, unicodedata
ROOT = os.getcwd()
STOP = set('''aber alle allem allen aller alles also andere anderen anderer anders auch bei beim beide beiden bereits bzw dabei daher damit dann dass dadurch denen deren dessen diese diesem diesen dieser dieses durch eine einem einen einer eines einige etwa etwas falsch gegen hier ihre ihren immer innerhalb jedoch kann keine keinen können korrekt lassen mehr meist mehrere nach nicht noch nur oder ohne richtig sehr sich sind sowie über unter viele vom von vor während wenn werden wird wurde wurden zum zur zwischen weil welche welcher sondern antwort antworten aussage aussagen option optionen frage fragen lösung lösungsbogen dagegen deshalb daran damit stimmt'''.split())

def words(t):
    t = unicodedata.normalize('NFKC', t.lower())
    return {w for w in re.findall(r'[a-zäöüß0-9₀-₉⁺⁻]{5,}', t) if w not in STOP}

_pages = {}
def pages(topic):
    if topic in _pages:
        return _pages[topic]
    p = f'{ROOT}/build/scripts/{topic}.txt'
    res = []
    if os.path.exists(p):
        txt = open(p).read()
        for m in re.finditer(r'--- (.+?) · Seite (\d+) ---\n(.*?)(?=\n--- |\n######## |\Z)', txt, re.S):
            res.append((m.group(1), int(m.group(2)), words(m.group(3))))
        # docx files have no page markers: treat each file as one block
        for m in re.finditer(r'######## DATEI: (.+?\.docx)\n(.*?)(?=\n######## |\Z)', txt, re.S):
            res.append((m.group(1), None, words(m.group(2))))
    _pages[topic] = res
    return res

def label(topic, text, src):
    ew = words(text)
    pg = pages(topic)
    m = re.search(r'S(?:eite|\.)\s*(\d+)', src or '')
    if pg and m:
        n = int(m.group(1))
        for f, p, w in pg:
            if p == n and f in src and len(ew & w) >= 2:
                return f'Skript: {f}, S. {n}', True
    if pg:
        best = max(pg, key=lambda x: len(ew & x[2]))
        if len(ew & best[2]) >= 3:
            f, p, _ = best
            return (f'Skript: {f}, S. {p}' if p else f'Skript: {f}'), True
    if src and src.lower().startswith('internet') and re.search(r'https?://', src):
        return src.replace('Internet:', 'Quelle:').strip(), False
    return 'Fachwissen – nicht ausdrücklich im Skript belegt', False

def attach(cid, topic, si, num, item):
    p = f'{ROOT}/build/explanations/{cid}.json'
    if not os.path.exists(p):
        return
    d = attach.cache.setdefault(cid, json.load(open(p)))
    e = d.get(f'{si}|{num}')
    if not e or not e.get('text'):
        return
    lab, from_script = label(topic, e['text'], e.get('source', ''))
    item['explanation'] = e['text'].strip()
    item['explanationSource'] = lab
    if e.get('conflict'):
        item['explanationConflict'] = True
    attach.stats[('script' if from_script else 'other')] += 1
attach.cache = {}
from collections import Counter
attach.stats = Counter()
