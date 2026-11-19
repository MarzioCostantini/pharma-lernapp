"""Extract questions + solution keys from the Pharma-Akademie PDFs.

Rules (Wortlaut-Treue):
  * Text comes from the PDF text layer where it exists; otherwise from Apple-Vision OCR of the page image.
  * Nothing is corrected or reworded. Only line breaks are joined (space, or nothing after a trailing hyphen).
  * Every question records where each line came from ("text" | "ocr"); anything uncertain is flagged for review.

Usage: python3 tools/extract/extract.py  (run from project root, after render.py + OCR)
Outputs build/extracted/<id>.json
"""
import fitz, json, os, re, sys, unicodedata

ROOT = os.getcwd()
MANIFEST = json.load(open(f'{ROOT}/tools/extract/manifest.json'))
OUT = f'{ROOT}/build/extracted'
os.makedirs(OUT, exist_ok=True)

WATERMARK = 'PHARMAAKADEMIE'


def nfc(s):
    return unicodedata.normalize('NFC', s)


def is_junk(text, conf=1.0):
    t = text.strip()
    if not t:
        return True
    letters = re.sub(r'[^A-Za-zÄÖÜäöü]', '', t).upper()
    if letters and len(letters) >= 2 and (letters in WATERMARK or ('PHARM' in letters and 'KADEM' in letters)):
        return True
    if re.fullmatch(r'[\W_]+', t):
        return True
    if conf < 0.35 and len(t) <= 4:
        return True
    return False


class Frag:
    __slots__ = ('t', 'x0', 'y0', 'x1', 'y1', 'src', 'conf')

    def __init__(s, t, x0, y0, x1, y1, src, conf=1.0):
        s.t, s.x0, s.y0, s.x1, s.y1, s.src, s.conf = t, x0, y0, x1, y1, src, conf

    @property
    def yc(s):
        return (s.y0 + s.y1) / 2

    @property
    def h(s):
        return s.y1 - s.y0


def embedded_frags(page):
    """visible text-layer lines. Invisible text (render mode 3 = a scanner's OCR layer) is NOT original text
    and is ignored; those regions are read by our own OCR instead."""
    W, H = page.rect.width, page.rect.height
    out = []
    invis = [c[3] for t in page.get_texttrace() if t['type'] == 3 for c in t['chars']]
    d = page.get_text('dict')
    for b in d['blocks']:
        for l in b.get('lines', []):
            spans = [s for s in l['spans'] if s['text'].strip()]
            if invis:
                def hidden(sp):
                    cx = (sp['bbox'][0] + sp['bbox'][2]) / 2; cy = (sp['bbox'][1] + sp['bbox'][3]) / 2
                    return any(b0 <= cx <= b2 and b1 <= cy <= b3 for b0, b1, b2, b3 in invis) or any(
                        abs((b0 + b2) / 2 - cx) < 3 and abs((b1 + b3) / 2 - cy) < 3 for b0, b1, b2, b3 in invis[:0])
                spans = [sp for sp in spans if not any(
                    max(sp['bbox'][0], b0) < min(sp['bbox'][2], b2) and max(sp['bbox'][1], b1) < min(sp['bbox'][3], b3)
                    for b0, b1, b2, b3 in invis)]
            if not spans:
                continue
            # split a pdf line into pieces where there are large horizontal gaps (column layout)
            piece = [spans[0]]
            pieces = []
            for s in spans[1:]:
                gap = s['bbox'][0] - piece[-1]['bbox'][2]
                if gap > 25:
                    pieces.append(piece); piece = [s]
                else:
                    piece.append(s)
            pieces.append(piece)
            for pc in pieces:
                txt = ''
                for i, s in enumerate(pc):
                    if i and s['bbox'][0] - pc[i - 1]['bbox'][2] > 1.5 and not txt.endswith(' ') and not s['text'].startswith(' '):
                        txt += ' '
                    txt += s['text']
                x0 = min(s['bbox'][0] for s in pc); x1 = max(s['bbox'][2] for s in pc)
                y0 = min(s['bbox'][1] for s in pc); y1 = max(s['bbox'][3] for s in pc)
                out.append(Frag(nfc(txt.strip()), x0 / W, y0 / H, x1 / W, y1 / H, 'text'))
    return out


def ocr_frags(cid, kind, pno):
    p = f'{ROOT}/build/ocr/{cid}-{kind}-p{pno:02d}.json'
    d = json.load(open(p))
    return [Frag(nfc(l['t'].strip()), l['x0'], l['y0'], l['x1'], l['y1'], 'ocr', l['c']) for l in d['lines'] if l['t'].strip()]


def page_frags(cid, kind, page, pno):
    emb = [f for f in embedded_frags(page) if not is_junk(f.t)]
    ocr = [f for f in ocr_frags(cid, kind, pno) if not is_junk(f.t, f.conf)]
    nchars = sum(len(f.t.replace(' ', '')) for f in emb)
    if nchars < 80:
        return ocr, 'ocr'
    # text layer present: use it, but fill gaps where OCR sees text the text layer does not have
    result = list(emb)
    for o in ocr:
        overl = [e for e in emb if min(e.y1, o.y1) - max(e.y0, o.y0) > 0.5 * min(e.h, o.h)]
        cov = 0.0
        for e in overl:
            cov += max(0.0, min(e.x1, o.x1) - max(e.x0, o.x0))
        w = max(o.x1 - o.x0, 1e-6)
        if cov / w < 0.75:
            # OCR line is (partly) missing from the text layer -> replace overlapping text-layer pieces
            for e in overl:
                if max(0.0, min(e.x1, o.x1) - max(e.x0, o.x0)) > 0.3 * (e.x1 - e.x0) and e in result:
                    result.remove(e)
            result.append(o)
    return result, 'text'


class Row:
    def __init__(s, frags, page):
        frags.sort(key=lambda f: f.x0)
        s.frags = frags
        s.page = page
        s.x0 = frags[0].x0
        s.y0 = min(f.y0 for f in frags)
        s.y1 = max(f.y1 for f in frags)
        s.src = 'ocr' if any(f.src == 'ocr' for f in frags) else 'text'
        s.minconf = min(f.conf for f in frags)
        s.text = ' '.join(f.t for f in frags)

    def __repr__(s):
        return f'<p{s.page} x{s.x0:.3f} y{s.y0:.3f} {s.src} {s.text!r}>'


def build_rows(frags, page):
    frags = sorted(frags, key=lambda f: f.yc)
    rows, cur = [], []
    for f in frags:
        if cur:
            ref = sum(g.yc for g in cur) / len(cur)
            hh = min(min(g.h for g in cur), f.h)
            if abs(f.yc - ref) < 0.45 * hh:
                cur.append(f); continue
            rows.append(Row(cur, page))
        cur = [f]
    if cur:
        rows.append(Row(cur, page))
    return rows


def catalog_rows(cid, kind):
    doc = fitz.open(f'{ROOT}/sources/{cid}-{kind}.pdf')
    allrows, modes = [], []
    for i, page in enumerate(doc):
        frags, mode = page_frags(cid, kind, page, i + 1)
        modes.append(mode)
        rows = build_rows(frags, i + 1)
        # drop footer ("Fortbildung zum/r ...", page number) and the logo band
        keep = []
        for r in rows:
            if r.y0 > 0.9:
                continue
            if re.match(r'^Fortbildung zum', r.text):
                continue
            if r.y1 < 0.085:
                continue
            keep.append(r)
        allrows.extend(keep)
    return allrows, modes, doc


# ---------------------------------------------------------------- questions
RE_Q = re.compile(r'^(\d{1,3})\s?[.,]\s*(.*)$')
RE_ANZ = re.compile(r'[\[(]?\s*Anzahl\s*der\s*korrekten\s*Antworten\s*[:;.]?\s*(\d)\s*[\]\)1I|l]?')
RE_OPT = re.compile(r'^\(?([a-eA-E])\s?[\)\]\}]\)?[:.]?\s*(.*)$')
RE_SECTION = re.compile(r'(Übungsaufgaben|Zuordnungen|Zuordnung|Zusatzfragen|Zusatz-Übungsaufgaben|Zusatzaufgaben)\s*$')
RE_LISTE = re.compile(r'^Liste\s*([12])\s*:?\s*(.*)$')


def join(parts):
    s = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if not s:
            s = p
        elif s.endswith('-') and not s.endswith(' -'):
            s += p
        else:
            s += ' ' + p
    return s


def split_inline_options(text):
    """'a) foo b) bar c) baz' -> [('a','foo'),('b','bar'),...] only if letters are consecutive from first."""
    ms = list(re.finditer(r'(?:(?<=\s)|^)\(?([a-e])\)\s', text))
    if len(ms) < 2:
        return None
    letters = [m.group(1) for m in ms]
    start = ord(letters[0])
    if letters != [chr(start + i) for i in range(len(letters))]:
        return None
    res = []
    for i, m in enumerate(ms):
        end = ms[i + 1].start() if i + 1 < len(ms) else len(text)
        res.append((m.group(1), text[m.end():end].strip()))
    if ms[0].start() != 0:
        return None
    return res


def split_inline_items(text):
    ms = list(re.finditer(r'(?:(?<=\s)|^)(\d{1,2})\.\s', text))
    if len(ms) < 2 or ms[0].start() != 0:
        return None
    nums = [int(m.group(1)) for m in ms]
    if nums != list(range(nums[0], nums[0] + len(nums))):
        return None
    return [(nums[i], text[m.end():(ms[i + 1].start() if i + 1 < len(ms) else len(text))].strip()) for i, m in enumerate(ms)]


_IMG = {}


def ink(cid, kind, page, x0, x1, y0, y1):
    """fraction of dark pixels in a normalised box of the cleaned page image"""
    import numpy as np
    from PIL import Image
    key = (cid, kind, page)
    if key not in _IMG:
        _IMG[key] = np.array(Image.open(f'{ROOT}/build/clean/{cid}-{kind}-p{page:02d}.png').convert('L')) < 128
    a = _IMG[key]; H, W = a.shape
    box = a[int(y0 * H):int(y1 * H) + 1, int(x0 * W):int(x1 * W) + 1]
    return float(box.mean()) if box.size else 0.0


def marker_geometry(rows):
    """x of option markers (a), b) ...) and of option text, learned from rows whose marker was recognised"""
    mx, tx = [], []
    for r in rows:
        f0 = r.frags[0]
        if RE_OPT.match(f0.t):
            mx.append(f0.x0)
            m = RE_OPT.match(f0.t)
            if m.group(2) == '' and len(r.frags) > 1:
                tx.append(r.frags[1].x0)
    if not mx:
        return None
    mx.sort(); m = mx[len(mx) // 2]
    t = sorted(tx)[len(tx) // 2] if tx else m + 0.03
    return m, t


def parse_questions(cid):
    rows, modes, doc = catalog_rows(cid, 'fragen')
    # left margin of question numbers: smallest x0 among numbered rows (robust: 10th percentile)
    xs = sorted(r.x0 for r in rows if RE_Q.match(r.text))
    qx = xs[max(0, len(xs) // 10)] if xs else 0.1
    sections, sec, q = [], None, None
    title = None
    geo = marker_geometry(rows)

    def close_q():
        nonlocal q
        if q is not None and sec is not None:
            sec['questions'].append(q)
        q = None

    for idx, r in enumerate(rows):
        t = r.text
        # section header (title line in caps sits right above)
        if RE_SECTION.search(t) and not RE_Q.match(t) and len(t) < 90 and r.y0 < 0.25:
            close_q()
            name = t
            if sec is None or sec['name'] != name:
                prev = rows[idx - 1] if idx else None
                if prev is not None and prev.page == r.page and prev.text.isupper():
                    title = prev.text
                sec = {'name': name, 'title': title, 'questions': []}
                sections.append(sec)
            continue
        if t.isupper() and len(t) < 60 and r.y0 < 0.2 and not RE_Q.match(t):
            # caps title line (e.g. "HORMONE"); attached to next section header
            continue
        if sec is None:
            sec = {'name': '(ohne Abschnitt)', 'title': None, 'questions': []}
            sections.append(sec)
        m = RE_Q.match(t)
        expected = (q['num'] + 1) if q is not None else (sec['questions'][-1]['num'] + 1 if sec['questions'] else 1)
        if m and int(m.group(1)) == expected and r.x0 < qx + 0.02 and (q is None or q['state'] != 'liste1' or r.x0 < q['listx'] - 0.01):
            close_q()
            q = {'num': int(m.group(1)), 'textParts': [m.group(2)], 'hint': None, 'k': None, 'stem': [],
                 'options': [], 'liste1': [], 'liste2': [], 'state': 'q', 'srcs': {r.src}, 'pages': [r.page],
                 'y0': r.y0, 'y1': r.y1, 'flags': [], 'listx': 1.0, 'rows': [r.text]}
            # [Anzahl ...] on same row
            am = RE_ANZ.search(m.group(2))
            if am:
                q['textParts'] = [m.group(2)[:am.start()].strip()]
                q['hint'] = am.group(0).strip(); q['k'] = int(am.group(1)); q['state'] = 'stem'
                rest = m.group(2)[am.end():].strip()
                if rest:
                    q['stem'].append(rest)
            continue
        if q is None:
            sec.setdefault('orphans', []).append(t)
            continue
        q['srcs'].add(r.src); q['rows'].append(t)
        if r.page not in q['pages']:
            q['pages'].append(r.page)
        q['y1'] = r.y1 if r.page == q['pages'][-1] else q['y1']
        if r.src == 'ocr' and r.minconf < 0.5:
            q['flags'].append(f'OCR unsicher: "{t}"')
        am = RE_ANZ.search(t)
        if am and q['k'] is None:
            before = t[:am.start()].strip()
            if before:
                q['textParts'].append(before)
            q['hint'] = '[Anzahl der korrekten Antworten: %s]' % am.group(1)
            q['k'] = int(am.group(1)); q['state'] = 'stem'
            rest = t[am.end():].strip()
            if rest:
                q['stem'].append(rest)
            continue
        lm = RE_LISTE.match(t)
        if lm:
            q['state'] = 'liste' + lm.group(1)
            if lm.group(2):
                t = lm.group(2)
            else:
                continue
        if q['state'] == 'liste1':
            items = split_inline_items(t)
            if items:
                q['liste1'].extend([list(x) for x in items]); q['listx'] = min(q['listx'], r.x0); continue
            im = RE_Q.match(t)
            if im:
                q['liste1'].append([int(im.group(1)), im.group(2)]); q['listx'] = min(q['listx'], r.x0); continue
            if q['liste1']:
                q['liste1'][-1][1] = join([q['liste1'][-1][1], t]); continue
            q['textParts'].append(t); continue
        if q['state'] == 'liste2':
            inl = split_inline_options(t)
            if inl:
                q['liste2'].extend([list(x) for x in inl]); continue
            om = RE_OPT.match(t)
            if om:
                q['liste2'].append([om.group(1).lower(), om.group(2)]); continue
            if q['liste2']:
                q['liste2'][-1][1] = join([q['liste2'][-1][1], t]); continue
            continue
        inl = split_inline_options(t)
        om = RE_OPT.match(t)
        if (not inl and not om and geo and q['state'] in ('stem', 'opts') and r.src == 'ocr'
                and abs(r.x0 - geo[1]) < 0.015
                and ink(cid, 'fragen', r.page, geo[0] - 0.006, geo[1] - 0.008, r.y0, r.y1) > 0.02):
            # option marker present in the image but not read by OCR: new option starts here
            q['state'] = 'opts'
            q['options'].append(['?', t, '?'])
            q['flags'].append(f'Optionsbuchstabe nicht gelesen (Position {len(q["options"])})')
            continue
        if q['state'] in ('q', 'stem', 'opts') and (inl or om):
            q['state'] = 'opts'
            if inl:
                for L, tx in inl:
                    q['options'].append([L, tx, L])
            else:
                q['options'].append([om.group(1).lower(), om.group(2), om.group(1)])
            continue
        if q['state'] == 'opts':
            q['options'][-1][1] = join([q['options'][-1][1], t]); continue
        if q['state'] == 'stem':
            q['stem'].append(t); continue
        # still in question text (multi-line) -- numbered list without "Liste 1:" (figure-based Zuordnung)
        im = RE_Q.match(t)
        if im and r.x0 > qx + 0.005 and q['k'] is None:
            q['liste1'].append([int(im.group(1)), im.group(2)]); q['state'] = 'liste1'; q['listx'] = r.x0
            continue
        q['textParts'].append(t)
    close_q()
    return sections, modes, doc


def finalize(sections, cid):
    out = []
    for s in sections:
        qs = []
        for q in s['questions']:
            fl = list(q['flags'])
            isZ = bool(q['liste1'])
            item = {'num': q['num'], 'text': join(q['textParts']), 'source': 'ocr' if 'ocr' in q['srcs'] else 'text',
                    'pages': q['pages'], 'y0': round(q['y0'], 4), 'y1': round(q['y1'], 4)}
            if isZ:
                item['type'] = 'zuordnung'
                item['liste1'] = [{'n': n, 'text': t} for n, t in q['liste1']]
                item['liste2'] = [{'l': l, 'text': t} for l, t in q['liste2']]
                if q['stem']:
                    item['stem'] = join(q['stem'])
                if not q['liste2']:
                    item['figure'] = True
                    fl.append('Zuordnung mit Abbildung: Liste 2 nur als Bild')
                nums = [n for n, _ in q['liste1']]
                if nums != list(range(1, len(nums) + 1)):
                    fl.append(f'Liste 1 Nummerierung unvollständig: {nums}')
                if q['options']:
                    fl.append('Zuordnung enthält zusätzlich a)-e)-Optionen')
                    item['liste2'] = item['liste2'] + [{'l': l, 'text': t} for l, t, _ in q['options']]
            else:
                item['type'] = 'mc'
                item['hint'] = q['hint']
                item['k'] = q['k']
                if q['stem']:
                    item['stem'] = join(q['stem'])
                letters = [o[0] for o in q['options']]
                exp = [chr(97 + i) for i in range(len(letters))]
                opts = []
                for i, (L, tx, raw) in enumerate(q['options']):
                    opts.append({'l': exp[i] if i < 5 else L, 'text': tx})
                if letters != exp:
                    fl.append(f'Optionsbuchstaben erkannt als {letters}')
                item['options'] = opts
                if len(opts) != 5:
                    fl.append(f'{len(opts)} Antwortmöglichkeiten statt 5')
                if any(not o['text'] for o in opts):
                    fl.append('leere Antwortmöglichkeit')
                if q['k'] is None:
                    fl.append('„Anzahl der korrekten Antworten" nicht gefunden')
            if not item['text']:
                fl.append('Fragetext leer')
            item['flags'] = fl
            qs.append(item)
        nums = [q['num'] for q in qs]
        sflags = []
        if nums != list(range(1, len(nums) + 1)):
            sflags.append(f'Nummernfolge: {nums}')
        if s.get('orphans'):
            sflags.append(f'Zeilen ohne Frage: {s["orphans"][:5]}')
        out.append({'name': s['name'], 'title': s['title'], 'questions': qs, 'flags': sflags})
    return out


# ---------------------------------------------------------------- solutions
RE_SOLKEY = re.compile(r'^(\d?\s?[a-eA-E](?:\s*[,;.]\s*\d?\s?[a-eA-E])*)$')
RE_SOLSEC = re.compile(r'Lösung')


def norm_key(s):
    s = s.replace(';', ',').replace('.', ',')
    parts = [p.strip().replace(' ', '') for p in s.split(',') if p.strip()]
    return [p.lower() for p in parts]


def parse_solutions(cid):
    rows, modes, doc = catalog_rows(cid, 'loesung')
    secs, sec = [], None
    for r in rows:
        t = r.text
        if RE_SOLSEC.search(t) and not re.match(r'^\d', t):
            sec = {'name': t, 'entries': {}, 'raw': [], 'src': set()}
            secs.append(sec)
            continue
        if sec is None or (t.isupper() and len(t) < 60):
            continue
        sec['raw'].append(t); sec['src'].add(r.src)
        # a row can contain "1. d, e 2. c" (text layer) or "1. a, e" or only "a, e" (number not recognised)
        toks = re.findall(r'(\d{1,3})\s?\.\s*((?:\d?[a-eA-E](?:\s*,\s*\d?[a-eA-E])*)?)', t)
        if toks:
            for n, k in toks:
                sec['entries'].setdefault(int(n), []).append({'key': norm_key(k) if k else None, 'y': r.y0, 'page': r.page})
        else:
            sec.setdefault('unnumbered', []).append({'key': t, 'y': r.y0, 'page': r.page})
    return secs, modes


def attach_unnumbered(sec):
    """Number rows whose key sits on its own fragment: pair number-only rows with key-only rows of same y.
    (Rows already merged by y in build_rows; this handles the remaining case where a number has no key.)"""
    return sec


def main(only=None):
    report = []
    for e in MANIFEST:
        if only and e['id'] not in only:
            continue
        cid = e['id']
        qsecs, qmodes, _ = parse_questions(cid)
        qsecs = finalize(qsecs, cid)
        ssecs, smodes = parse_solutions(cid)
        sol = []
        for s in ssecs:
            entries = {}
            for n, lst in s['entries'].items():
                keys = [x['key'] for x in lst]
                entries[n] = {'key': keys[0], 'dups': len(keys) > 1, 'page': lst[0]['page']}
            sol.append({'name': s['name'], 'entries': {str(k): v for k, v in sorted(entries.items())},
                        'unnumbered': s.get('unnumbered', []), 'source': 'ocr' if 'ocr' in s['src'] else 'text'})
        res = {'id': cid, 'topic': e['topic'], 'subtopic': e['subtopic'], 'qFile': e['qName'], 'lFile': e['lName'],
               'qModes': qmodes, 'sModes': smodes, 'sections': qsecs, 'solutions': sol}
        json.dump(res, open(f'{OUT}/{cid}.json', 'w'), ensure_ascii=False, indent=1)
        nq = sum(len(s['questions']) for s in qsecs)
        nfl = sum(1 for s in qsecs for q in s['questions'] if q['flags'])
        report.append(f"{cid:22s} q-sections={[ (s['name'][:30], len(s['questions'])) for s in qsecs]}  flagged={nfl}/{nq}  sol={[ (s['name'][:25], len(s['entries'])) for s in sol]}")
    print('\n'.join(report))


if __name__ == '__main__':
    main(sys.argv[1:] or None)
