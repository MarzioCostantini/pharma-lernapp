"""Render every PDF page to (a) a 200dpi reference PNG and (b) a cleaned 300dpi b/w PNG for OCR.
Cleaning removes the light-grey watermark and coloured (e.g. red hand-drawn) marks; it never alters text pixels."""
import fitz, glob, os, sys, numpy as np
from PIL import Image
root = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(f'{root}/build/clean', exist_ok=True)
for f in sorted(glob.glob(f'{root}/sources/*.pdf')):
    d = fitz.open(f); b = os.path.basename(f)[:-4]
    for i, p in enumerate(d):
        pm = p.get_pixmap(dpi=300)
        a = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.h, pm.w, pm.n)[:, :, :3].astype(int)
        gray = a.mean(axis=2); sat = a.max(axis=2) - a.min(axis=2)
        out = np.where((gray < 140) & (sat < 70), 0, 255).astype(np.uint8)
        Image.fromarray(out).save(f'{root}/build/clean/{b}-p{i+1:02d}.png')
