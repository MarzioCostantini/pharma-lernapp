"""Build build/scripts/<Thema>.txt from the teaching scripts, including text that exists only as images.

PDF pages without a text layer and images inside Word files are read with Apple Vision OCR
(tools/extract/ocr). Markers:  "--- <file> · Seite N ---"  /  "--- <file> · Bild N (Texterkennung) ---"
"""
import fitz, json, os, re, subprocess, zipfile, sys

ROOT = os.getcwd()
MAN = json.load(open(f'{ROOT}/tools/extract/scripts_manifest.json'))
IMG = f'{ROOT}/build/scriptimg'
os.makedirs(IMG, exist_ok=True)
OCR = f'{ROOT}/tools/extract/ocr'


def ocr_files(paths):
    out = {}
    for i in range(0, len(paths), 80):
        res = subprocess.run([OCR] + paths[i:i + 80], capture_output=True, text=True).stdout
        for line in res.splitlines():
            try:
                d = json.loads(line)
            except Exception:
                continue
            ls = sorted(d.get('lines', []), key=lambda l: (round(l['y0'] * 60), l['x0']))
            out[d['file']] = '\n'.join(l['t'] for l in ls if l['c'] > 0.3)
    return out


def docx_images(path, stem):
    """images of a .docx in document order"""
    z = zipfile.ZipFile(path)
    rels = z.read('word/_rels/document.xml.rels').decode('utf8', 'ignore')
    rid2target = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="(media/[^"]+)"', rels))
    rid2target.update({a: b for b, a in re.findall(r'Target="(media/[^"]+)"[^>]*Id="(rId\d+)"', rels)})
    doc = z.read('word/document.xml').decode('utf8', 'ignore')
    order, seen = [], set()
    for rid in re.findall(r'r:embed="(rId\d+)"', doc):
        t = rid2target.get(rid)
        if t and t not in seen:
            seen.add(t); order.append(t)
    files = []
    for k, t in enumerate(order, 1):
        ext = os.path.splitext(t)[1].lower()
        if ext not in ('.png', '.jpg', '.jpeg', '.tif', '.tiff', '.gif', '.bmp'):
            continue
        p = f'{IMG}/{stem}-bild{k:03d}{ext}'
        if not os.path.exists(p):
            open(p, 'wb').write(z.read('word/' + t))
        files.append((k, p))
    return files


def main():
    stats = {}
    for topic, files in MAN.items():
        parts = []
        for fid, name in files:
            ext = os.path.splitext(name)[1].lower()
            src = f'{ROOT}/scripts-src/{fid}{ext}'
            stem = re.sub(r'\W+', '_', name)[:40]
            if ext == '.docx':
                txt = subprocess.run(['textutil', '-convert', 'txt', '-stdout', src], capture_output=True, text=True).stdout
                imgs = docx_images(src, stem)
                o = ocr_files([p for _, p in imgs])
                blocks = [f'\n--- {name} · Bild {k} (Texterkennung) ---\n{o.get(p, "")}' for k, p in imgs if len(o.get(p, '').strip()) > 15]
                parts.append(f'\n\n######## DATEI: {name}\n{txt}' + ''.join(blocks))
                stats[name] = f'Text {len(txt)} Zeichen, {len(blocks)} Bilder mit Text'
            else:
                d = fitz.open(src)
                pages, need = [], []
                for i, pg in enumerate(d):
                    t = pg.get_text()
                    if len(t.strip()) < 40:
                        p = f'{IMG}/{stem}-s{i + 1:03d}.png'
                        if not os.path.exists(p):
                            pg.get_pixmap(dpi=170).save(p)
                        need.append((i, p)); pages.append(None)
                    else:
                        pages.append(t)
                o = ocr_files([p for _, p in need])
                for i, p in need:
                    pages[i] = o.get(p, '')
                body = ''.join(f'\n--- {name} · Seite {i + 1}{" (Texterkennung)" if any(i == j for j, _ in need) else ""} ---\n{t}' for i, t in enumerate(pages))
                parts.append(f'\n\n######## DATEI: {name} ({len(d)} Seiten, {len(need)} per Texterkennung)\n' + body)
                stats[name] = f'{len(d)} Seiten, {len(need)} per Texterkennung'
        txt = ''.join(parts)
        open(f'{ROOT}/build/scripts/{topic}.txt', 'w').write(txt)
        print(f'{topic:42s} {len(txt):>8} Zeichen')
    json.dump(stats, open(f'{ROOT}/build/scripts/_stats.json', 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
