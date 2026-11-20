"""Join extracted questions with solution keys, run the quality checks and write the app content.

Outputs:
  app/public/content/catalog.json        questions + solutions + status/reasons
  app/public/content/crops/<id>.webp     image of each question as printed in the original PDF
  app/public/content/sol/<cat>-p<n>.webp Lösungsbogen pages (reference)
  app/public/content/pdfs/<cat>-*.pdf    original PDFs (reference)
  build/review-report.md                 everything that needs a human look
Manual corrections read off the original pages live in tools/extract/overrides.json (with a note each).
"""
import fitz, json, os, re, shutil, hashlib, unicodedata, sys
sys.path.insert(0, os.path.join(os.getcwd(), 'tools/extract'))
import explanations as EXPL
import tips as TIPS
from PIL import Image

ROOT = os.getcwd()
MAN = json.load(open(f'{ROOT}/tools/extract/manifest.json'))
OUT = f'{ROOT}/app/public/content'
for d in ('crops', 'sol', 'pdfs'):
    os.makedirs(f'{OUT}/{d}', exist_ok=True)
OVR_PATH = f'{ROOT}/tools/extract/overrides.json'
OVR = json.load(open(OVR_PATH)) if os.path.exists(OVR_PATH) else {}


def render_crop(doc, parts, path, dpi=110):
    """parts: [(page_no, y0, y1)] normalised; stacked vertically"""
    imgs = []
    for pno, y0, y1 in parts:
        page = doc[pno - 1]
        r = page.rect
        clip = fitz.Rect(r.x0 + r.width * 0.06, r.y0 + r.height * max(0, y0), r.x1 - r.width * 0.04, r.y0 + r.height * min(1, y1))
        pm = page.get_pixmap(dpi=dpi, clip=clip)
        imgs.append(Image.frombytes('RGB', (pm.width, pm.height), pm.samples))
    # remove a student's red pen marks (circled answers) so the reference image never reveals a solution
    import numpy as np
    cleaned = []
    for im in imgs:
        a = np.asarray(im).astype(int)
        red = (a[:, :, 0] > 140) & (a[:, :, 1] < 120) & (a[:, :, 2] < 120) & (a[:, :, 0] - a[:, :, 1] > 60)
        a[red] = 255
        cleaned.append(Image.fromarray(a.astype('uint8')))
    imgs = cleaned
    W = max(i.width for i in imgs); H = sum(i.height for i in imgs)
    canvas = Image.new('RGB', (W, H), 'white'); y = 0
    for i in imgs:
        canvas.paste(i, (0, y)); y += i.height
    canvas.save(path, 'WEBP', quality=80)


def norm_text(s):
    return re.sub(r'\W+', ' ', unicodedata.normalize('NFKC', s).lower()).strip()


def main():
    allq, cats, report = [], [], []
    dupidx = {}
    for e in MAN:
        cid = e['id']
        ex = json.load(open(f'{ROOT}/build/extracted/{cid}.json'))
        so = json.load(open(f'{ROOT}/build/solutions/{cid}.json'))
        shutil.copy(f'{ROOT}/sources/{cid}-fragen.pdf', f'{OUT}/pdfs/{cid}-fragen.pdf')
        shutil.copy(f'{ROOT}/sources/{cid}-loesung.pdf', f'{OUT}/pdfs/{cid}-loesung.pdf')
        qdoc = fitz.open(f'{ROOT}/sources/{cid}-fragen.pdf')
        ldoc = fitz.open(f'{ROOT}/sources/{cid}-loesung.pdf')
        for i, p in enumerate(ldoc):
            pm = p.get_pixmap(dpi=110)
            Image.frombytes('RGB', (pm.width, pm.height), pm.samples).save(f'{OUT}/sol/{cid}-p{i + 1}.webp', 'WEBP', quality=80)
        cats.append({'id': cid, 'topic': e['topic'], 'subtopic': e['subtopic'], 'qFile': e['qName'], 'lFile': e['lName']})
        draft_secs = [s for s in ex['sections'] if s['questions']]
        vpath = f'{ROOT}/build/verified/{cid}.json'
        verified = os.path.exists(vpath)
        catrep = []
        if verified:
            vj = json.load(open(vpath))
            qsecs = vj['sections']
            catrep += [f'Hinweis: {n}' for n in vj.get('catalogNotes', []) if n]
        else:
            qsecs = draft_secs
            catrep.append('Noch nicht mit den Originalseiten abgeglichen')
        ssecs = so['sections']
        # y-position of each question start from the draft (for the original-image crop)
        import difflib
        draft_by_num = {}
        for ds in draft_secs:
            for dq in ds['questions']:
                draft_by_num.setdefault(dq['num'], []).append(dq)

        def locate(q):
            cands = draft_by_num.get(q['num'], [])
            if not cands:
                return None
            return max(cands, key=lambda d: difflib.SequenceMatcher(None, d['text'][:120], q['text'][:120]).ratio())

        starts = []
        loc = {}
        for si, s in enumerate(qsecs):
            for q in s['questions']:
                d = locate(q)
                if d is not None:
                    pg = (q.get('pages') or d['pages'])[0]
                    y0 = d['y0'] if d['pages'][0] == pg else 0.1
                else:
                    pg = (q.get('pages') or [1])[0]; y0 = 0.1
                loc[(si, q['num'])] = (pg, y0)
                starts.append((pg, y0, si, q['num']))
        starts.sort()
        nextstart = {}
        for i, (pg, y, si, n) in enumerate(starts):
            nextstart[(si, n)] = starts[i + 1][:2] if i + 1 < len(starts) else (len(qdoc), 0.9)
        for si, s in enumerate(qsecs):
            sol = ssecs[si]['entries'] if si < len(ssecs) else {}
            for q in s['questions']:
                qid = f'{cid}|{si}|{q["num"]}'
                if verified:
                    reasons = [f'Unklar im Original: {u}' for u in (q.get('unclear') or [])]
                    key = q.get('solution')
                else:
                    reasons = list(q.get('flags', []))
                    ent = sol.get(str(q['num']))
                    key = ent['key'] if ent else None
                    if ent:
                        reasons += [f'Lösung: {f}' for f in ent['flags']]
                    reasons.append('Text per Texterkennung gelesen – noch nicht mit dem Original abgeglichen')
                o = OVR.get(qid, {})
                for fld in ('text', 'stem', 'hint', 'options', 'liste1', 'liste2', 'figure', 'columns'):
                    if fld in o:
                        q[fld] = o[fld]
                if 'solution' in o:
                    key = o['solution']
                reasons += o.get('reasons', [])
                if o.get('resolved'):
                    reasons = []  # checked by hand against the original page image
                if key is None:
                    reasons.append('Keine Lösung im Lösungsbogen gefunden')
                elif q['type'] == 'mc':
                    letters = [x['l'] for x in q.get('options', [])]
                    if any(len(k) != 1 for k in key):
                        reasons.append(f'Lösung {key} passt nicht zu Multiple Choice')
                    if any(k not in letters for k in key):
                        reasons.append(f'Lösung {key} enthält Buchstaben ohne Antwortmöglichkeit')
                    if q.get('hint') and q.get('k') and len(key) != q['k']:
                        reasons.append(f'Anzahl Lösungen {len(key)} ≠ „Anzahl der korrekten Antworten: {q["k"]}"')
                    if len(letters) < 2:
                        reasons.append('Weniger als 2 Antwortmöglichkeiten')
                else:
                    if any(not re.fullmatch(r'\d+[a-z]', k) for k in key):
                        reasons.append(f'Lösung {key} passt nicht zu Zuordnung')
                    l2 = [x['l'].lower() for x in q.get('liste2', [])]
                    if l2 and any(k[-1] not in l2 for k in key):
                        reasons.append(f'Lösung verweist auf Buchstaben, die in Liste 2 fehlen: {key}')
                    if not l2:
                        reasons.append('Liste 2 fehlt')
                sig = hashlib.md5(norm_text(q['text'] + ' '.join(x['text'] for x in q.get('options', []))).encode()).hexdigest()
                dup = dupidx.get(sig)
                dupidx.setdefault(sig, qid)
                pg0, y0 = loc[(si, q['num'])]
                ny = nextstart[(si, q['num'])]
                parts = []
                last = ny[0] if ny[1] > 0.12 else ny[0] - 1
                for pg in range(pg0, max(pg0, last) + 1):
                    a = y0 - 0.008 if pg == pg0 else 0.09
                    b = (ny[1] - 0.004) if pg == ny[0] else 0.9
                    if b > a + 0.01:
                        parts.append((pg, a, b))
                crop = f'crops/{cid}-{si}-{q["num"]}.webp'
                if parts:
                    render_crop(qdoc, parts, f'{OUT}/{crop}')
                solpage = 1
                ent = sol.get(str(q['num']))
                if ent:
                    solpage = ent['page']
                item = {
                    'id': qid, 'catalogId': cid, 'topic': e['topic'], 'subtopic': e['subtopic'],
                    'section': s['name'], 'num': q['num'], 'type': q['type'], 'text': q['text'],
                    'solution': key, 'crop': crop if parts else None,
                    'solCrop': f'sol/{cid}-p{solpage}.webp',
                    'source': {'qFile': e['qName'], 'lFile': e['lName'], 'pages': q.get('pages') or [pg0],
                               'origin': 'verified' if verified else q.get('source', 'ocr')},
                }
                for fld in ('hint', 'k', 'stem', 'options', 'liste1', 'liste2', 'figure', 'columns'):
                    if q.get(fld) not in (None, [], ''):
                        item[fld] = q[fld]
                if dup:
                    item['duplicateOf'] = dup
                if not TIPS.attach(cid, e['topic'], si, q['num'], item):
                    EXPL.attach(cid, e['topic'], si, q['num'], item)
                    if item.get('explanation'):
                        item['explanationOrigin'] = 'skript' if item.get('explanationSource', '').startswith('Skript') else 'claude'
                item['reasons'] = reasons
                item['status'] = 'review' if reasons else 'ok'
                allq.append(item)
        report.append((cid, catrep))
    content = {'generatedAt': __import__('datetime').datetime.now().isoformat(timespec='seconds'), 'catalogs': cats, 'questions': allq}
    json.dump(content, open(f'{OUT}/catalog.json', 'w'), ensure_ascii=False)
    # report
    lines = ['# Prüfbericht', '']
    n_ok = sum(q['status'] == 'ok' for q in allq)
    lines.append(f'{len(allq)} Fragen, davon {n_ok} ohne Befund, {len(allq) - n_ok} zur Prüfung.\n')
    for cid, cr in report:
        qs = [q for q in allq if q['catalogId'] == cid]
        lines.append(f'## {cid} ({len(qs)} Fragen, {sum(q["status"] == "review" for q in qs)} zur Prüfung)')
        lines += [f'- **Katalog:** {c}' for c in cr]
        for q in qs:
            rs = [r for r in q['reasons'] if not r.startswith('Text per Texterkennung')]
            if rs:
                lines.append(f'- {q["section"]} Nr. {q["num"]}: ' + '; '.join(rs))
        lines.append('')
    open(f'{ROOT}/build/review-report.md', 'w').write('\n'.join(lines))
    print(lines[2]); print('Erklärungen (alt):', dict(EXPL.attach.stats), '| Lerntipps (neu):', dict(TIPS.stats))
    from collections import Counter
    c = Counter(re.sub(r'[\d\[\]\'",]+', '#', r)[:60] for q in allq for r in q['reasons'])
    for k, v in c.most_common(25):
        print(v, k)


if __name__ == '__main__':
    main()
