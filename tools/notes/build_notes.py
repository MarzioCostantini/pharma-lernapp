"""Cut the handwritten notes out of the Goodnotes PDF exports, one image per question.

Usage: python3 tools/notes/build_notes.py <topic>=<goodnotes-export.pdf>=<blank.pdf> [...]
  topic   nerven | herz (prefix of the catalog ids)
  export  PDF exported from Goodnotes (with handwriting)
  blank   the PDF that was imported into Goodnotes ("… Lösungen mit Notizen", without handwriting)

Every question in those PDFs is followed by one box "Meine Notizen"; the n-th box belongs to the n-th question of
the catalogs. Handwriting = difference between export and blank. Questions without a note get no image.
Output: app/public/content/notes/*.webp and app/public/content/notes.json ({question id: [{src, w, h}]}).
Topics that are not given on the command line keep their existing notes.
"""
import json, os, sys
import fitz
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
OUT = f'{ROOT}/app/public/content'
Z = 2            # render scale
FILL = (247, 249, 254)   # box background
CATALOGS = {'nerven': ['nerven-nmg', 'nerven-ppk'], 'herz': ['herz-nmg', 'herz-ppk']}


def render(page):
    pm = page.get_pixmap(matrix=fitz.Matrix(Z, Z), alpha=False)
    return np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.width, 3).astype(int)


def find_boxes(img):
    """Vertical extents of the note boxes: runs of box background in the narrow strip left of any content."""
    strip = img[:, 42 * Z:46 * Z]
    on = (np.abs(strip - np.array(FILL)).max(axis=2) <= 4).mean(axis=1) > 0.9
    runs, start = [], None
    for y, v in enumerate(list(on) + [False]):
        if v and start is None:
            start = y
        elif not v and start is not None:
            runs.append([start, y]); start = None
    merged = []
    for r in runs:   # printed lines may interrupt the strip for a few pixels
        if merged and r[0] - merged[-1][1] <= 4:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return [r for r in merged if r[1] - r[0] > 40 * Z]


def split(pen, printed, y1, h):
    """Border between two questions: middle of the largest pen-free gap between a box and the next question's heading."""
    head = y1 + 3 * Z + int(np.argmax(printed[y1 + 3 * Z:]))
    end = min(h, head + 12 * Z)
    best, start = (0, y1 + 4 * Z), None
    for y in range(y1, end + 1):
        free = y < end and not pen[y].any()
        if free and start is None:
            start = y
        elif not free and start is not None:
            best = max(best, (y - start, (start + y) // 2)); start = None
    return min(best[1], head - 2 * Z) if best[1] > y1 else y1 + 4 * Z


def main():
    cat = json.load(open(f'{OUT}/catalog.json'))
    os.makedirs(f'{OUT}/notes', exist_ok=True)
    path = f'{OUT}/notes.json'
    index = json.load(open(path)) if os.path.exists(path) else {}
    for arg in sys.argv[1:]:
        topic, exp_path, blank_path = arg.split('=')
        ids = [q['id'] for c in CATALOGS[topic] for q in cat['questions'] if q['catalogId'] == c]
        for i in ids:
            for n in index.pop(i, []):
                if os.path.exists(f'{OUT}/{n["src"]}'):
                    os.remove(f'{OUT}/{n["src"]}')
        exp, blank = fitz.open(exp_path), fitz.open(blank_path)
        off = len(exp) - len(blank)   # extra notebook pages were added in front
        k = 0
        for pno, bp in enumerate(blank):
            a, b = render(bp), render(exp[pno + off])
            h, w = min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1])
            a, b = a[:h, :w], b[:h, :w]
            ink = np.abs(a - b).max(axis=2) > 40
            photos = [i['bbox'] for i in bp.get_image_info()]
            boxes = find_boxes(a)
            # on the printed question only pen strokes count, not highlighter
            pen = (a.mean(axis=2) - b.mean(axis=2)) > 90
            printed = (a.max(axis=2) < 130).any(axis=1)
            top = 0
            for bi, (y0, y1) in enumerate(boxes):
                bottom = h if bi == len(boxes) - 1 else split(pen, printed, y1, h)
                m = pen.copy()
                m[y0:y1] = ink[y0:y1]
                m[:top] = m[bottom:] = False
                for p in photos:   # photographed paper notes that are part of the blank PDF
                    if 44 < p[0] < 60 and y0 / Z + 10 < p[1] and p[3] <= y1 / Z + 2:
                        m[int(p[1] * Z):int(p[3] * Z), int(p[0] * Z):int(p[2] * Z)] = True
                q_top, top = top, bottom
                qid = ids[k]; k += 1
                if m.sum() < 60:
                    print('ohne Notiz:', qid); continue
                ys, xs = np.where(m.any(axis=1))[0], np.where(m.any(axis=0))[0]
                pad = 6 * Z
                first = ys[0]
                if first < y0 - 30 * Z:   # written next to the question: show the whole question for context
                    first = min(first, q_top + int(np.argmax(printed[q_top:y0])))
                cy0, cy1 = max(q_top, first - pad), min(bottom, ys[-1] + pad)
                cx0, cx1 = max(0, min(xs[0] - pad, 40 * Z)), min(w, xs[-1] + pad)
                src = f'notes/{qid.replace("|", "-")}.webp'
                im = Image.fromarray(b[cy0:cy1, cx0:cx1].astype('uint8'))
                im.save(f'{OUT}/{src}', 'WEBP', quality=80)
                index[qid] = [{'src': src, 'w': im.width, 'h': im.height}]
                if ys[0] < y0 - 2 * Z or ys[-1] > y1 + 2 * Z:
                    print('über den Rand:', qid, 'Seite', pno + 1)
        assert k == len(ids), f'{topic}: {k} Notizfelder, aber {len(ids)} Fragen'
        print(topic, sum(i in index for i in ids), 'von', len(ids), 'Fragen mit Notiz')
    json.dump(index, open(path, 'w'), ensure_ascii=False, indent=0, sort_keys=True)


main()
