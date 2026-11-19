"""Read solution keys (Lösungsbögen) robustly.

Text-layer pages: parsed from the text layer.
Image/vector pages: the table is cut into rows (dotted rules removed); each row is read twice independently:
  (1) Apple-Vision OCR of the row image, (2) glyph template matching of the answer cell
  (templates are learned from rows where OCR read every glyph). A key is accepted only when both agree,
  or when one is missing and the other is complete; disagreements are flagged for manual review.
Output: build/solutions/<id>.json  {sections:[{name, entries:{num:{key:[..], how, flags}}}]}
"""
import fitz, json, os, re, subprocess, sys, glob
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.getcwd()
MANIFEST = json.load(open(f'{ROOT}/tools/extract/manifest.json'))
OUT = f'{ROOT}/build/solutions'; os.makedirs(OUT, exist_ok=True)
TMP = f'{ROOT}/build/solrows'; os.makedirs(TMP, exist_ok=True)
sys.path.insert(0, f'{ROOT}/tools/extract')
import extract  # noqa


def bands_of(path):
    a = np.array(Image.open(path).convert('L')) < 128
    H, W = a.shape
    cnt = a.sum(axis=1)
    rule = np.zeros(H, bool)
    for y in range(H):
        if cnt[y] > 120:
            xs = np.nonzero(a[y])[0]
            if xs[-1] - xs[0] > 0.18 * W and cnt[y] < 0.6 * (xs[-1] - xs[0]):
                rule[y] = True
    # dotted rules are thin: keep only runs of <= 5 flagged pixel rows (text lines are much taller)
    y = 0
    while y < H:
        if rule[y]:
            y0 = y
            while y < H and rule[y]:
                y += 1
            if y - y0 > 5:
                rule[y0:y] = False
        y += 1
    b = a.copy()
    for y in np.nonzero(rule)[0]:
        b[max(0, y - 1):y + 2] = False
    ink = b.sum(axis=1) > 0
    bands, y = [], 0
    while y < H:
        if ink[y]:
            y0 = y
            while y < H and ink[y]:
                y += 1
            if y - y0 > 8:
                bands.append((y0, y))
        y += 1
    return b, bands, W, H


def cells_of(row):
    """split a row bitmap into horizontal cells separated by gaps > 4% width"""
    W = row.shape[1]
    colink = row.any(axis=0)
    xs = np.nonzero(colink)[0]
    if len(xs) == 0:
        return []
    cells, start, prev = [], xs[0], xs[0]
    for x in xs[1:]:
        if x - prev > 0.04 * W:
            cells.append((start, prev + 1)); start = x
        prev = x
    cells.append((start, prev + 1))
    return cells


def save_img(bits, path, scale=2):
    img = Image.fromarray(np.where(bits, 0, 255).astype(np.uint8))
    img = img.resize((img.width * scale, img.height * scale), Image.LANCZOS)
    canvas = Image.new('L', (img.width + 200, img.height + 120), 255)
    canvas.paste(img, (100, 60)); canvas.save(path)


def run_ocr(paths):
    res = {}
    for i in range(0, len(paths), 200):
        out = subprocess.run([f'{ROOT}/tools/extract/ocr'] + paths[i:i + 200], capture_output=True, text=True).stdout
        for line in out.splitlines():
            d = json.loads(line)
            res[d['file']] = ' '.join(l['t'] for l in sorted(d['lines'], key=lambda l: l['x0']))
    return res


def components(cell):
    lab, n = ndimage.label(cell, structure=np.ones((3, 3)))
    objs = ndimage.find_objects(lab)
    comps = []
    for i, sl in enumerate(objs):
        m = lab[sl] == i + 1
        comps.append({'x0': sl[1].start, 'x1': sl[1].stop, 'y0': sl[0].start, 'y1': sl[0].stop, 'm': m})
    comps.sort(key=lambda c: c['x0'])
    if not comps:
        return []
    hmax = max(c['y1'] - c['y0'] for c in comps)
    for c in comps:
        c['h'] = c['y1'] - c['y0']
        c['dot'] = c['h'] < 0.12 * hmax
    big = [c for c in comps if c['h'] >= 0.5 * hmax]
    top_x = max(c['y0'] for c in big)  # top of x-height letters (largest y0 among full glyphs)
    minh = min(c['h'] for c in big)
    for c in comps:
        # comma: starts clearly below the x-height top and is short
        c['comma'] = c['y0'] >= top_x + 0.35 * minh and c['h'] < 0.8 * minh
        if c['comma']:
            c['dot'] = False
    return comps


def feat(c, base_h):
    m = c['m'].astype(np.float32)
    img = Image.fromarray((m * 255).astype(np.uint8)).resize((20, 24), Image.BILINEAR)
    v = np.asarray(img, np.float32) / 255.0
    h = (c['y1'] - c['y0']) / base_h; w = (c['x1'] - c['x0']) / base_h
    return np.concatenate([v.ravel(), [h * 4, w * 4, (c['y0'] / base_h) * 4]])


def glyphs(cell):
    comps = [c for c in components(cell) if not c['dot']]
    return [c for c in comps if not c['comma']], comps


def parse_key_text(t):
    t = t.replace(';', ',').replace(' ', '')
    if not re.fullmatch(r'(\d?[a-eA-E],?)+', t):
        return None
    return [p.lower() for p in t.split(',') if p]


def main():
    bank_X, bank_y = [], []
    pending = []  # (catalog, page, rowinfo)
    allres = {}
    # ---------- pass 1: collect rows + OCR
    for e in MANIFEST:
        cid = e['id']
        doc = fitz.open(f'{ROOT}/sources/{cid}-loesung.pdf')
        pages = []
        for i, page in enumerate(doc):
            emb = [f for f in extract.embedded_frags(page) if not extract.is_junk(f.t)]
            if sum(len(f.t.replace(' ', '')) for f in emb) >= 30:
                rows = extract.build_rows(emb, i + 1)
                pages.append({'mode': 'text', 'rows': [r.text for r in rows if not r.text.startswith('Fortbildung')]})
                continue
            b, bands, W, H = bands_of(f'{ROOT}/build/clean/{cid}-loesung-p{i + 1:02d}.png')
            prow = []
            for j, (y0, y1) in enumerate(bands):
                if y0 / H > 0.92 or y1 / H < 0.085:
                    continue
                row = b[max(0, y0 - 3):y1 + 3]
                cells = cells_of(row)
                rp = f'{TMP}/{cid}-p{i + 1}-r{j:03d}.png'
                save_img(row[:, cells[0][0]:cells[-1][1]], rp)
                info = {'path': rp, 'y': y0 / H, 'cells': cells, 'cellimgs': []}
                for k, (x0, x1) in enumerate(cells):
                    cp = f'{TMP}/{cid}-p{i + 1}-r{j:03d}-c{k}.png'
                    save_img(row[:, x0:x1], cp, 3)
                    info['cellimgs'].append(cp)
                info['bits'] = [row[:, x0:x1] for x0, x1 in cells]
                prow.append(info)
            pages.append({'mode': 'ocr', 'rows': prow})
        allres[cid] = pages
    paths = [r['path'] for p in sum(allres.values(), []) if p['mode'] == 'ocr' for r in p['rows']]
    paths += [c for p in sum(allres.values(), []) if p['mode'] == 'ocr' for r in p['rows'] for c in r['cellimgs']]
    ocr = run_ocr(paths)
    # ---------- build template bank from rows where OCR of the key cell is complete
    for pages in allres.values():
        for p in pages:
            if p['mode'] != 'ocr':
                continue
            for r in p['rows']:
                r['ocr'] = ocr.get(r['path'], '')
                if len(r['bits']) < 2:
                    continue
                kt = ocr.get(r['cellimgs'][-1], '')
                key = parse_key_text(kt)
                if not key:
                    continue
                chars = ''.join(key)
                gl, _ = glyphs(r['bits'][-1])
                if len(gl) == len(chars):
                    bh = r['bits'][-1].shape[0]
                    for c, ch in zip(gl, chars):
                        bank_X.append(feat(c, bh)); bank_y.append(ch)
    bank_X = np.array(bank_X); bank_y = np.array(bank_y)
    print('template bank:', len(bank_y), {ch: int((bank_y == ch).sum()) for ch in sorted(set(bank_y))})

    LET = np.isin(bank_y, list('abcde')); DIG = ~LET

    def nn(c, bh, mask):
        d = ((bank_X[mask] - feat(c, bh)) ** 2).sum(axis=1)
        o = np.argsort(d)[:5]
        votes = list(bank_y[mask][o])
        ch = max(set(votes), key=votes.count)
        return ch, votes.count(ch) / 5

    def classify(cell):
        gl, comps = glyphs(cell)
        bh = cell.shape[0]
        if not gl:
            return None, 1.0
        groups, cur = [], []
        for c in comps:
            if c['dot']:
                continue
            if c['comma']:
                if cur: groups.append(cur); cur = []
                continue
            cur.append(c)
        if cur: groups.append(cur)
        worst = 0.0; parts = []
        for gi, g in enumerate(groups):
            if len(g) == 2:
                # Zuordnung pair "<digit><letter>": the digit is the Liste-1 position, which must equal gi+1
                d, conf_d = nn(g[0], bh, DIG)
                l, conf = nn(g[1], bh, LET)
                if d != str(gi + 1) and str(gi + 1) in set(bank_y):
                    worst = max(worst, 0.5)
                parts.append(str(gi + 1) + l); worst = max(worst, 1 - conf)
            elif len(g) == 1:
                l, conf = nn(g[0], bh, LET); parts.append(l); worst = max(worst, 1 - conf)
            else:
                return None, 1.0
        kinds = {len(p) for p in parts}
        if len(kinds) > 1:
            return None, 1.0
        return parts, worst

    # ---------- pass 2: assemble sections
    summary = []
    for cid, pages in allres.items():
        secs, sec = [], None
        for pi, p in enumerate(pages):
            if p['mode'] == 'text':
                for t in p['rows']:
                    if re.search('Lösung', t) and not re.match(r'^\d', t):
                        sec = {'name': t, 'entries': {}}; secs.append(sec); continue
                    if sec is None or t.isupper():
                        continue
                    for n, k in re.findall(r'(\d{1,3})\s?\.\s*((?:\d?[a-eA-E](?:\s*,\s*\d?[a-eA-E])*)?)', t):
                        sec['entries'][int(n)] = {'key': parse_key_text(k) if k else None, 'how': 'text', 'flags': [] if k else ['Lösung leer'], 'page': pi + 1}
                continue
            for r in p['rows']:
                t = r['ocr']
                if re.search(r'L[öo]sung', t):
                    nm_ = re.sub(r'^.*?(L[öo]sung)', lambda m: m.group(0), t)
                    sec = {'name': re.sub(r'^.*?(L[öo]sung)', lambda m: m.group(0), t), 'entries': {}, 'rows': []}
                    secs.append(sec); continue
                if sec is None or (t.isupper() and len(r['bits']) == 1):
                    continue
                if re.search(r'[A-Za-zÄÖÜäöüß]{4,}', t):
                    continue  # footer/heading text, never part of a key row
                if len(r['bits']) < 2:
                    sec.setdefault('rows', []).append({'num': None, 'ocrnum': t, 'key': None, 'flags': [f'Zeile nicht lesbar: "{t}"'], 'page': pi + 1}); continue
                numtxt = ocr.get(r['cellimgs'][0], '')
                nm = re.match(r'^\s*(\d{1,3})\s*\.?\s*$', numtxt)
                kocr = parse_key_text(ocr.get(r['cellimgs'][-1], ''))
                ktpl, unsure = classify(r['bits'][-1])
                fl = []
                if kocr and ktpl and kocr == ktpl:
                    key, how = kocr, 'ocr+glyph'
                elif kocr and ktpl and kocr != ktpl:
                    key, how = None, 'conflict'; fl.append(f'OCR "{",".join(kocr)}" ≠ Glyphen "{",".join(ktpl)}"')
                elif ktpl and not kocr:
                    key, how = ktpl, 'glyph'
                    if unsure > 0.4:
                        fl.append('Glyphen-Erkennung unsicher')
                elif kocr:
                    key, how = kocr, 'ocr'
                else:
                    key, how = None, 'none'; fl.append('Lösung nicht lesbar')
                sec.setdefault('rows', []).append({'num': int(nm.group(1)) if nm else None, 'ocrnum': numtxt, 'key': key, 'how': how, 'flags': fl, 'page': pi + 1, 'tablerow': True})
        # number rows: OCR'd number, or position in the strictly sequential table (1,2,3,... per section)
        for s in secs:
            rows = s.pop('rows', None)
            if rows is None:
                continue
            # drop rows that carry neither a readable number nor a readable key (stray marks)
            rows = [rw for rw in rows if rw['num'] is not None or rw['key'] or rw.get('tablerow')]
            byp = {}
            for rw in rows:
                byp.setdefault(rw['page'], []).append(rw)
            nxt = None
            for pg in sorted(byp):
                prs = byp[pg]
                offs = [rw['num'] - i for i, rw in enumerate(prs) if rw['num'] is not None]
                off = max(set(offs), key=offs.count) if offs else (nxt if nxt is not None else 1)
                if offs and offs.count(off) < 0.6 * len(offs):
                    for rw in prs:
                        rw['flags'].append('Nummerierung auf dieser Seite uneinheitlich')
                if nxt is not None and off != nxt:
                    for rw in prs:
                        rw['flags'].append(f'Seite beginnt mit Nr. {off}, erwartet {nxt}')
                for i, rw in enumerate(prs):
                    pos = i + off
                    if rw['num'] is not None and rw['num'] != pos:
                        rw['flags'].append(f'Nummer gelesen als {rw["num"]}, Tabellenposition {pos}')
                    if pos in s['entries']:
                        rw['flags'].append('doppelte Nummer')
                    s['entries'][pos] = {'key': rw['key'], 'how': rw.get('how', 'none'), 'flags': rw['flags'], 'page': rw['page']}
                nxt = off + len(prs)
        # a header repeated on the next page continues the previous table (its numbers go on, not restart at 1)
        merged = []
        for s in secs:
            nums = [int(k) for k in s['entries']]
            if merged and merged[-1]['name'] == s['name'] and nums and min(nums) > 1 and min(nums) == max(int(k) for k in merged[-1]['entries']) + 1:
                merged[-1]['entries'].update(s['entries'])
            else:
                merged.append(s)
        secs = merged
        json.dump({'id': cid, 'sections': [{'name': s['name'], 'entries': {str(k): v for k, v in s['entries'].items()}} for s in secs]},
                  open(f'{OUT}/{cid}.json', 'w'), ensure_ascii=False, indent=1)
        nfl = sum(1 for s in secs for v in s['entries'].values() if v['flags'] or not v['key'])
        summary.append(f"{cid:22s} {[(s['name'][-28:], len(s['entries'])) for s in secs]} flagged={nfl}")
    print('\n'.join(summary))


if __name__ == '__main__':
    main()
