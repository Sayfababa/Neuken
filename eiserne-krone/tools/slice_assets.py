#!/usr/bin/env python3
"""Zerlegt die Sprite-Sheets aus art-src/ in einzelne, bereinigte WebP-Dateien unter public/assets/.

Aufruf (im Ordner eiserne-krone): python3 tools/slice_assets.py
- Fast unsichtbare Randpixel (Deckkraft < 24) werden entfernt (roter Freistell-Saum).
- Verkleinern mit vormultiplizierter Transparenz, damit keine Farbsäume entstehen.
- Jedes Motiv wird auf seinen sichtbaren Inhalt zugeschnitten.
- Farbgebung „düster“ (Rückmeldung Auftraggeber: zu hell, zu fröhlich): Sättigung und Helligkeit je Ordner
  gesenkt, Schatten leicht kalt, Kontrast angehoben (GRADE).
"""
from pathlib import Path
from PIL import Image
import numpy as np

SRC = Path('art-src')
OUT = Path('public/assets')


def clean(im: Image.Image) -> Image.Image:
    a = np.array(im.convert('RGBA'))
    low = a[..., 3] < 24
    a[low] = 0
    return Image.fromarray(a, 'RGBA')


def trim(im: Image.Image) -> Image.Image:
    box = im.getchannel('A').point(lambda v: 255 if v >= 24 else 0).getbbox()
    return im.crop(box) if box else im


def resize(im: Image.Image, w: int, h: int | None = None) -> Image.Image:
    if h is None:
        h = round(im.height * w / im.width)
    return im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')


# (Sättigung, Helligkeit, Kontrast) je Ordner bzw. Datei – 1,0 = unverändert
GRADE = {
    'terrain': (0.5, 0.66, 1.12), 'settlements': (0.6, 0.76, 1.1), 'buildings': (0.6, 0.76, 1.1),
    'units': (0.65, 0.8, 1.08), 'heraldry': (0.75, 0.85, 1.05), 'icons': (0.75, 0.88, 1.05),
    'portraits': (0.8, 0.88, 1.06), 'backgrounds': (0.6, 0.7, 1.1),
    'ui/parchment': (0.55, 0.68, 1.08), 'ui/button_gold': (0.5, 0.62, 1.1), 'ui/frame': (0.6, 0.75, 1.05),
    'ui/button': (0.7, 0.8, 1.05), 'ui/button_pressed': (0.7, 0.8, 1.05), 'ui/seal': (0.8, 0.8, 1.05),
    'ui/divider': (0.6, 0.75, 1.0), 'ui': (0.7, 0.8, 1.05),
}


def grade(im: Image.Image, path: str) -> Image.Image:
    key = path.rsplit('.', 1)[0]
    g = GRADE.get(key) or GRADE.get(key.split('/')[0])
    if not g:
        return im
    sat, bright, contrast = g
    a = np.array(im.convert('RGBA')).astype(np.float32) / 255.0
    rgb = a[..., :3]
    lum = (rgb * np.array([0.299, 0.587, 0.114], dtype=np.float32)).sum(-1, keepdims=True)
    rgb = lum + (rgb - lum) * sat                                   # entsättigen
    rgb = np.clip((rgb - 0.5) * contrast + 0.5, 0, 1)                # Kontrast
    rgb = rgb * bright                                              # abdunkeln
    shadow = (1 - lum) ** 2                                         # kalte, grünlich-graue Schatten
    rgb = rgb * (1 - 0.08 * shadow * np.array([1.0, 0.6, -0.2], dtype=np.float32))
    a[..., :3] = np.clip(rgb, 0, 1)
    return Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'RGBA')


def save(im: Image.Image, path: str, quality: int = 86) -> None:
    im = grade(im, path)
    p = OUT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, 'WEBP', quality=quality, method=6)


def grid(name: str, cols: int, rows: int, names: list[str], folder: str, width: int, fit_h: int | None = None) -> None:
    sheet = clean(Image.open(SRC / name))
    cw, ch = sheet.width / cols, sheet.height / rows
    for i, n in enumerate(names):
        if not n:
            continue
        c, r = i % cols, i // cols
        cell = sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
        im = trim(cell)
        if fit_h:  # in Box width × fit_h einpassen
            s = min(width / im.width, fit_h / im.height)
            im = resize(im, max(1, round(im.width * s)), max(1, round(im.height * s)))
        else:
            im = resize(im, width)
        save(im, f'{folder}/{n}.webp')


def hex_tiles() -> None:
    """Gelände: auf exakt 0,866 : 1 (spitzes Sechseck) bringen, damit die Kacheln nahtlos sitzen."""
    sheet = clean(Image.open(SRC / '01-terrain.png'))
    names = ['grassland', 'farmland', 'forest', 'darkforest', 'hills', 'mountains', 'highmountains', 'swamp',
             'snow', 'wasteland', 'grassland_river', 'farmland_river', 'coast', 'lake', 'sea', 'shallows']
    cw, ch = sheet.width / 4, sheet.height / 4
    for i, n in enumerate(names):
        c, r = i % 4, i // 4
        im = trim(sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))
        save(resize(im, 222, 256), f'terrain/{n}.webp', 88)


def ui_kit() -> None:
    """Oberflächen-Bausatz: freie Anordnung, Motive über zusammenhängende Flächen finden."""
    sheet = clean(Image.open(SRC / '06-ui.png'))
    a = np.array(sheet)[..., 3] >= 24
    from collections import deque
    seen = np.zeros_like(a)
    boxes = []
    H, W = a.shape
    step = 3  # grobes Raster genügt zum Finden der Flächen
    for y in range(0, H, step):
        for x in range(0, W, step):
            if not a[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            y0 = y1 = y
            x0 = x1 = x
            while q:
                cy, cx = q.popleft()
                y0, y1, x0, x1 = min(y0, cy), max(y1, cy), min(x0, cx), max(x1, cx)
                for ny, nx in ((cy + step, cx), (cy - step, cx), (cy, cx + step), (cy, cx - step)):
                    if 0 <= ny < H and 0 <= nx < W and a[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if (y1 - y0) * (x1 - x0) > 2000:
                boxes.append((x0, y0, x1 + step, y1 + step))
    boxes.sort(key=lambda b: (round(b[1] / 60), b[0]))
    for k, b in enumerate(boxes):
        print('UI-Fläche', k, b)
    return boxes, sheet


def main() -> None:
    hex_tiles()
    grid('02-settlements.png', 4, 2, ['hamlet', 'village', 'town', 'city', 'capital', 'fortress', 'ruin', 'besieged'], 'settlements', 300)
    grid('03-buildings.png', 4, 2, ['farm', 'lumber_camp', 'quarry', 'iron_mine', 'fishery', 'market', 'barracks', 'town_hall'], 'buildings', 220)
    grid('04-units.png', 4, 2, ['militia', 'spearmen', 'archers', 'light_cavalry', 'camp', 'march', 'battle', 'siege'], 'units', 220)
    grid('05-icons.png', 4, 4, ['gold', 'food', 'wood', 'stone', 'iron', 'prestige', 'stability', 'people',
                                'hourglass', 'war', 'scroll', 'shield', 'castle', 'quill', 'skull', 'torch'], 'icons', 96, 96)
    grid('07-heraldry.png', 5, 2, ['raven', 'firs', 'thistle', 'wolf', 'ship', 'flame', 'wheat', 'eagle', 'owl', 'bear'], 'heraldry', 128)
    grid('08-portraits.png', 4, 4, ['king', 'queen', 'old_king', 'young_king', 'prince', 'princess', 'boy', 'girl',
                                    'lord', 'lady', 'knight', 'widow', 'chancellor', 'priest', 'spymaster', 'physician'], 'portraits', 240)
    boxes, sheet = ui_kit()
    names = ['frame', 'button', 'button_pressed', 'button_gold', 'seal', 'parchment', 'divider', 'leather', 'iron',
             'corner_tl', 'corner_tr', 'corner_bl', 'corner_br']
    order = sorted(boxes, key=lambda b: (b[1], b[0]))
    # Feste Zuordnung nach Lage im Blatt (siehe ART_PROMPTS.md, Prompt 6)
    def pick(cond):
        return next(b for b in order if cond(b))
    frame = pick(lambda b: b[0] < 300 and b[1] < 100)
    buttons = sorted([b for b in order if b[0] > 600 and b[1] < 400 and (b[3] - b[1]) < 130], key=lambda b: b[1])
    seal = pick(lambda b: b[0] < 400 and 380 < b[1] < 450)
    parch = pick(lambda b: b[0] > 550 and 380 < b[1] < 450)
    divider = pick(lambda b: (b[3] - b[1]) < 60 and (b[2] - b[0]) > 600)
    leather = pick(lambda b: b[0] < 400 and 700 < b[1] < 760)
    iron = pick(lambda b: b[0] > 600 and 700 < b[1] < 760)
    corners = sorted([b for b in order if b[1] > 1050], key=lambda b: b[0])
    sizes = {'frame': 300, 'button': 420, 'seal': 180, 'parchment': 640, 'divider': 520, 'leather': 400, 'iron': 400, 'corner': 90}
    for name, b, w in [('frame', frame, sizes['frame']), ('seal', seal, sizes['seal']), ('parchment', parch, sizes['parchment']),
                       ('divider', divider, sizes['divider']), ('leather', leather, sizes['leather']), ('iron', iron, sizes['iron'])]:
        save(resize(trim(sheet.crop(b)), w), f'ui/{name}.webp')
    for name, b in zip(['button', 'button_pressed', 'button_gold'], buttons):
        save(resize(trim(sheet.crop(b)), sizes['button']), f'ui/{name}.webp')
    for name, b in zip(['corner_tl', 'corner_tr', 'corner_bl', 'corner_br'], corners):
        save(resize(trim(sheet.crop(b)), sizes['corner']), f'ui/{name}.webp')
    title = Image.open(SRC / '10-title.png').convert('RGB')
    (OUT / 'backgrounds').mkdir(parents=True, exist_ok=True)
    grade(title.resize((760, round(title.height * 760 / title.width)), Image.LANCZOS), 'backgrounds/title.webp').convert('RGB').save(OUT / 'backgrounds/title.webp', 'WEBP', quality=82)

if __name__ == '__main__':
    main()
