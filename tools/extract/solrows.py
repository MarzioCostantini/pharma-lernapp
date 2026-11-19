"""Split a solution-table page (cleaned b/w image) into one image per table row, with the dotted rule lines
removed and the row upscaled + padded, so the OCR reads each '<Nr.>  <Lösung>' line reliably."""
import sys, os, numpy as np
from PIL import Image

def rows_for(path, outdir):
    a = np.array(Image.open(path).convert('L')) < 128
    H, W = a.shape
    cnt = a.sum(axis=1)
    # dotted rule lines: rows with many dark pixels spread wide
    rule = np.zeros(H, bool)
    for y in range(H):
        if cnt[y] > 120:
            xs = np.nonzero(a[y])[0]
            if xs[-1] - xs[0] > 0.18 * W and cnt[y] < 0.6 * (xs[-1] - xs[0]):
                rule[y] = True
    b = a.copy(); b[rule] = False
    # also clear 2px neighbourhood of rules
    for y in np.nonzero(rule)[0]:
        b[max(0, y - 2):y + 3][:, :] &= ~a[max(0, y - 2):y + 3].astype(bool) | ~np.repeat(rule[max(0,y-2):y+3,None],W,1)
    ink = b.sum(axis=1) > 0
    # text bands
    bands, y = [], 0
    while y < H:
        if ink[y]:
            y0 = y
            while y < H and ink[y]: y += 1
            if y - y0 > 8: bands.append((y0, y))
        y += 1
    os.makedirs(outdir, exist_ok=True)
    out = []
    for i, (y0, y1) in enumerate(bands):
        crop = b[max(0, y0 - 4):y1 + 4]
        xs = np.nonzero(crop.any(axis=0))[0]
        crop = crop[:, xs[0]:xs[-1] + 1]
        img = Image.fromarray(np.where(crop, 0, 255).astype(np.uint8))
        img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
        canvas = Image.new('L', (img.width + 200, img.height + 120), 255); canvas.paste(img, (100, 60))
        p = f'{outdir}/r{i:03d}_{y0/H:.4f}_{xs[0]/W:.4f}.png'
        canvas.save(p); out.append(p)
    return out

if __name__ == '__main__':
    for p in sys.argv[2:]:
        b = os.path.basename(p)[:-4]
        rows_for(p, f'{sys.argv[1]}/{b}')
