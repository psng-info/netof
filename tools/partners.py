"""Pack 11 PSNG partner logos with bespoke dissected radial motifs into src/generated/partners.webp and src/generated/partners.json."""
import json, math, pathlib, shutil
import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = pathlib.Path('/Users/lenne/Documents/Github/psng.info/src/content/partners')
ASSETS = ROOT / 'assets/partners'
OUT = ROOT / 'src/generated/partners.webp'
OUT_JSON = ROOT / 'src/generated/partners.json'
TEAM_YAML = pathlib.Path('/Users/lenne/Documents/Github/psng.info/src/content/team')

ACCENTS = [
    '#0dadef', '#0debff', '#e01438', '#c7a8ef', '#ffd161',
    '#24c27a', '#e0b866', '#5b7bff', '#38d6ff', '#52a8e6', '#2ea899',
]

PARTNERS = [
    'alps', 'bpsa', 'lucys', 'nachtschatten',
    'parab', 'parea', 'psychedelia-stiftung', 'psychedelic-germany',
    'psychedelicare', 'spsn', 'unepsi',
]

TILE = 384
C = (TILE - 1) / 2.0
OUT_R = 179.0

ASSETS.mkdir(parents=True, exist_ok=True)
OUT.parent.mkdir(parents=True, exist_ok=True)

for slug in PARTNERS:
    src = SRC_DIR / slug / 'logo.webp'
    dst = ASSETS / f'{slug}.webp'
    if src.exists() and (not dst.exists() or src.stat().st_mtime > dst.stat().st_mtime):
        shutil.copy2(src, dst)

yy, xx = np.mgrid[:TILE, :TILE].astype(np.float32)
dist = np.hypot(xx - C, yy - C)
ang = np.arctan2(yy - C, xx - C)
outer_mask = np.clip((OUT_R - dist) / 7.0, 0.0, 1.0)


def glow_bed(c0, c1, r_core=112.0, r_fade=162.0, alpha=232.0):
    t = np.clip(dist / r_fade, 0.0, 1.0)
    rgb = np.array(c0) + (np.array(c1) - np.array(c0)) * (t[..., None] ** 1.2)
    a = np.where(dist <= r_core, 1.0, np.clip(1.0 - (dist - r_core) / (r_fade - r_core), 0.0, 1.0))
    a = (a * a * (3.0 - 2.0 * a)) * alpha
    arr = np.zeros((TILE, TILE, 4), dtype=np.uint8)
    arr[..., :3] = np.clip(np.rint(rgb), 0, 255).astype(np.uint8)
    arr[..., 3] = np.clip(np.rint(a * outer_mask), 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def crop_alpha(im, thresh=10):
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > thresh)
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)) if len(xs) else im


def fit_box(im, max_w, max_h):
    s = min(max_w / im.width, max_h / im.height)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.Resampling.LANCZOS)


def compose(bed, motif_draw_fn, fg, fg_clip_r=None):
    motif = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    motif_draw_fn(ImageDraw.Draw(motif))
    out = Image.alpha_composite(bed, motif)
    if fg is not None:
        layer = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
        layer.paste(fg, ((TILE - fg.width) // 2, (TILE - fg.height) // 2), fg)
        if fg_clip_r is not None:
            la = np.asarray(layer).copy()
            cm = np.clip((fg_clip_r - dist) / 2.5, 0.0, 1.0)
            la[..., 3] = np.clip(np.rint(la[..., 3] * cm), 0, 255).astype(np.uint8)
            layer = Image.fromarray(la)
        out = Image.alpha_composite(out, layer)
    arr = np.asarray(out).copy()
    arr[..., 3] = np.clip(np.rint(arr[..., 3] * outer_mask), 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def draw_alps(d):
    cols = [(20, 175, 242, 200), (88, 60, 196, 195), (235, 42, 95, 200), (255, 165, 32, 205), (42, 188, 102, 195)]
    for i in range(18):
        a = i * (2 * math.pi / 18) + 0.15
        r0 = 92 + (i % 3) * 14
        r1 = 152 + (i % 2) * 20
        da = 0.22 - (i % 2) * 0.05
        pts = [
            (C + math.cos(a) * r1, C + math.sin(a) * r1),
            (C + math.cos(a - da) * r0, C + math.sin(a - da) * r0),
            (C + math.cos(a + da) * r0, C + math.sin(a + da) * r0),
        ]
        d.polygon(pts, fill=cols[i % len(cols)])


def draw_bpsa(d):
    for i in range(16):
        a = i * (2 * math.pi / 16)
        t = 0.5 + 0.5 * math.cos(a)
        col = (int(20 + 225 * t), int(230 - 170 * t), 255, 210)
        r0, r1, r2 = 104, 138 + (i % 2) * 10, 168
        a2 = a + (0.14 if i % 2 else -0.14)
        p0 = (C + math.cos(a) * r0, C + math.sin(a) * r0)
        p1 = (C + math.cos(a) * r1, C + math.sin(a) * r1)
        p2 = (C + math.cos(a2) * r2, C + math.sin(a2) * r2)
        d.line([p0, p1, p2], fill=col, width=3)
        d.ellipse((p2[0] - 5, p2[1] - 5, p2[0] + 5, p2[1] + 5), fill=col)


def draw_lucys(d):
    cols = [(220, 22, 62, 185), (78, 168, 152, 185), (242, 200, 60, 180), (244, 118, 114, 185)]
    for i in range(22):
        a = i * (2 * math.pi / 22) + 0.1
        r = 106 + ((i * 37) % 62)
        rad = 7 + (i % 4) * 4
        x, y = C + math.cos(a) * r, C + math.sin(a) * r
        d.ellipse((x - rad, y - rad, x + rad, y + rad), fill=cols[i % len(cols)])


def draw_nachtschatten(d):
    for i in range(20):
        a = i * (2 * math.pi / 20)
        light = math.cos(a) < 0
        col = (255, 248, 240, 195) if light else (42, 16, 52, 205)
        edge = (220, 175, 210, 160)
        r0, r1 = 96, 172
        da = 0.09
        pts = [
            (C + math.cos(a - da * 0.6) * r0, C + math.sin(a - da * 0.6) * r0),
            (C + math.cos(a - da) * r1, C + math.sin(a - da) * r1),
            (C + math.cos(a + da) * r1, C + math.sin(a + da) * r1),
            (C + math.cos(a + da * 0.6) * r0, C + math.sin(a + da * 0.6) * r0),
        ]
        d.polygon(pts, fill=col, outline=edge)


def draw_parab(d):
    for k, (r, w, col) in enumerate([(134, 3, (40, 16, 32, 190)), (148, 3, (255, 240, 230, 185)), (162, 3, (40, 16, 32, 175)), (174, 2, (255, 215, 195, 165))]):
        d.ellipse((C - r, C - r, C + r, C + r), outline=col, width=w)


def draw_parea(d):
    for i in range(12):
        a = i * (2 * math.pi / 12) + 0.25
        col = (36, 168, 108, 195) if i % 2 == 0 else (24, 96, 98, 195)
        r0, r1 = 104, 170
        mx, my = C + math.cos(a) * ((r0 + r1) * 0.5), C + math.sin(a) * ((r0 + r1) * 0.5)
        nx, ny = -math.sin(a) * 14, math.cos(a) * 14
        pts = [
            (C + math.cos(a) * r0, C + math.sin(a) * r0),
            (mx + nx, my + ny),
            (C + math.cos(a) * r1, C + math.sin(a) * r1),
            (mx - nx, my - ny),
        ]
        d.polygon(pts, fill=col)


def draw_stiftung(d):
    gold = (224, 188, 118, 215)
    d.ellipse((C - 134, C - 134, C + 134, C + 134), outline=gold, width=3)
    for i in range(16):
        a = i * (2 * math.pi / 16)
        r0, r1 = 132, 172
        a2 = a + (0.14 if i % 2 else -0.14)
        p0 = (C + math.cos(a) * r0, C + math.sin(a) * r0)
        p1 = (C + math.cos(a2) * r1, C + math.sin(a2) * r1)
        d.line([p0, p1], fill=gold, width=2)
        mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
        nx, ny = -math.sin(a2) * 7, math.cos(a2) * 7
        d.polygon([p0, (mx + nx, my + ny), p1, (mx - nx, my - ny)], fill=gold)


def draw_germany(d):
    for i in range(12):
        a = i * (2 * math.pi / 12)
        col = (72, 112, 255, 195) if i % 2 == 0 else (255, 42, 152, 195)
        r0, r1 = 122, 173
        if i % 2 == 0:
            # glowing mushroom cap silhouette
            cx, cy = C + math.cos(a) * 154, C + math.sin(a) * 154
            sx, sy = C + math.cos(a) * 124, C + math.sin(a) * 124
            d.line([sx, sy, cx, cy], fill=(230, 220, 255, 190), width=4)
            d.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=col)
        else:
            pts = [
                (C + math.cos(a) * r1, C + math.sin(a) * r1),
                (C + math.cos(a - 0.12) * r0, C + math.sin(a - 0.12) * r0),
                (C + math.cos(a + 0.12) * r0, C + math.sin(a + 0.12) * r0),
            ]
            d.polygon(pts, fill=col)


def draw_care(d):
    for r, col in [(136, (56, 212, 255, 170)), (154, (198, 76, 255, 150))]:
        d.ellipse((C - r, C - r, C + r, C + r), outline=col, width=3)
    for i in range(14):
        a = i * (2 * math.pi / 14)
        t = 0.5 + 0.5 * math.sin(a * 2)
        col = (int(56 + 150 * t), int(212 - 130 * t), 255, 200)
        r = 120 + (i % 3) * 18
        rad = 6 + (i % 2) * 4
        x, y = C + math.cos(a) * r, C + math.sin(a) * r
        d.ellipse((x - rad, y - rad, x + rad, y + rad), fill=col)


def draw_spsn(d):
    cols = [(164, 72, 134, 210), (96, 156, 214, 210), (144, 184, 96, 210), (192, 146, 78, 210), (168, 70, 74, 210), (88, 92, 168, 210)]
    pts = []
    for i in range(10):
        a = i * (2 * math.pi / 10) + 0.2
        r = 132 + (i % 3) * 14
        pts.append((C + math.cos(a) * r, C + math.sin(a) * r))
    for i in range(len(pts)):
        d.line([pts[i], pts[(i + 1) % len(pts)]], fill=(70, 96, 108, 175), width=2)
        if i % 2 == 0:
            d.line([pts[i], pts[(i + 3) % len(pts)]], fill=(70, 96, 108, 130), width=2)
    for i, (x, y) in enumerate(pts):
        d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=cols[i % len(cols)])


def draw_unepsi(d):
    for i in range(16):
        a = i * (2 * math.pi / 16)
        col = (46, 184, 166, 195) if i % 2 == 0 else (168, 100, 232, 195)
        r0, r1 = 128, 172
        d.line([(C + math.cos(a) * r0, C + math.sin(a) * r0), (C + math.cos(a) * r1, C + math.sin(a) * r1)], fill=col, width=3)
        if i % 2 == 1:
            sx, sy = C + math.cos(a) * 158, C + math.sin(a) * 158
            d.polygon([(sx, sy - 8), (sx + 3, sy - 3), (sx + 8, sy), (sx + 3, sy + 3), (sx, sy + 8), (sx - 3, sy + 3), (sx - 8, sy), (sx - 3, sy - 3)], fill=(255, 244, 232, 220))


atlas = Image.new('RGBA', (4 * TILE, 3 * TILE), (0, 0, 0, 0))

for idx, slug in enumerate(PARTNERS):
    im = Image.open(ASSETS / f'{slug}.webp').convert('RGBA')
    if slug == 'alps':
        tile = compose(glow_bed((255, 248, 244), (242, 210, 224), 95, 148, 235), draw_alps, fit_box(crop_alpha(im), 240, 240))
    elif slug == 'bpsa':
        tile = compose(glow_bed((255, 250, 248), (235, 208, 228), 96, 148, 235), draw_bpsa, fit_box(crop_alpha(im), 220, 220))
    elif slug == 'lucys':
        tile = compose(glow_bed((255, 248, 244), (245, 210, 218), 92, 145, 232), draw_lucys, fit_box(crop_alpha(im), 258, 258))
    elif slug == 'nachtschatten':
        im = im.crop((3, 3, im.width - 3, im.height - 3))
        fg = fit_box(im, 268, 268)
        framed = Image.new('RGBA', (fg.width + 4, fg.height + 4), (43, 10, 32, 255))
        framed.paste(fg, (2, 2))
        tile = compose(glow_bed((255, 245, 240), (224, 178, 206), 88, 142, 225), draw_nachtschatten, framed)
    elif slug == 'parab':
        tile = compose(glow_bed((255, 250, 245), (242, 214, 224), 108, 152, 235), draw_parab, fit_box(crop_alpha(im), 252, 252))
    elif slug == 'parea':
        arr = np.asarray(im).astype(np.float32)
        mn = arr[..., :3].min(-1)
        sat = arr[..., :3].max(-1) - mn
        bg = (mn > 234.0) & (sat < 18.0)
        fade = np.clip((242.0 - mn) / 10.0, 0.0, 1.0)
        arr[..., 3] = np.where(bg, arr[..., 3] * fade, arr[..., 3])
        im = crop_alpha(Image.fromarray(arr.astype(np.uint8)))
        tile = compose(glow_bed((255, 250, 244), (218, 244, 228), 92, 146, 235), draw_parea, fit_box(im, 258, 258))
    elif slug == 'psychedelia-stiftung':
        tile = compose(glow_bed((8, 40, 25), (14, 58, 36), 118, 158, 245), draw_stiftung, fit_box(im, 238, 238), fg_clip_r=126)
    elif slug == 'psychedelic-germany':
        tile = compose(glow_bed((246, 242, 255), (216, 198, 248), 108, 154, 235), draw_germany, fit_box(crop_alpha(im), 246, 246), fg_clip_r=126)
    elif slug == 'psychedelicare':
        tile = compose(glow_bed((255, 250, 252), (225, 206, 248), 92, 145, 225), draw_care, fit_box(crop_alpha(im), 228, 228))
    elif slug == 'spsn':
        tile = compose(glow_bed((255, 250, 248), (228, 236, 244), 106, 152, 235), draw_spsn, fit_box(crop_alpha(im), 258, 258))
    elif slug == 'unepsi':
        tile = compose(glow_bed((244, 250, 248), (226, 212, 242), 112, 154, 235), draw_unepsi, fit_box(crop_alpha(im), 250, 250), fg_clip_r=126)

    col, row = idx % 4, idx // 4
    atlas.paste(tile, (col * TILE, row * TILE))

atlas.save(OUT, 'WEBP', quality=88, method=6)
print('partners.webp', atlas.size, f'{OUT.stat().st_size / 1024:.1f} KB')


def _unquote(s):
    s = s.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'"):
        inner = s[1:-1]
        if s[0] == '"':
            inner = inner.replace('\\"', '"').replace('\\\\', '\\')
        return inner
    return s


def _split_kv(text):
    in_q = None
    esc = False
    for idx, ch in enumerate(text):
        if esc:
            esc = False
            continue
        if ch == '\\' and in_q == '"':
            esc = True
            continue
        if ch in ('"', "'"):
            in_q = None if in_q == ch else (ch if in_q is None else in_q)
        elif ch == ':' and in_q is None and (idx + 1 == len(text) or text[idx + 1] == ' '):
            return text[:idx].strip(), text[idx + 1:].strip()
    return text.strip(), ''


def load_yaml_file(path):
    text = path.read_text(encoding='utf-8')
    try:
        import yaml
        return yaml.safe_load(text)
    except ImportError:
        pass
    root = {}
    stack = [(-1, root)]
    for raw in text.splitlines():
        if not raw.strip() or raw.lstrip().startswith('#'):
            continue
        indent = len(raw) - len(raw.lstrip(' '))
        line = raw.strip()
        while len(stack) > 1 and indent <= stack[-1][0]:
            stack.pop()
        parent = stack[-1][1]
        key, val = _split_kv(line)
        if val == '':
            child = {}
            parent[key] = child
            stack.append((indent, child))
        else:
            parent[key] = _unquote(val)
    return root


def loc(val):
    if isinstance(val, dict):
        de = str(val.get('de', '')).strip()
        en = str(val.get('en', de)).strip() or de
        return {'de': de, 'en': en}
    s = str(val or '').strip()
    return {'de': s, 'en': s}


items = []
for idx, slug in enumerate(PARTNERS):
    data = load_yaml_file(SRC_DIR / slug / 'partner.yaml')
    links = []
    if data.get('url'):
        links.append({'label': {'de': 'Website', 'en': 'Website'}, 'url': data['url']})
    if data.get('instagramUrl'):
        links.append({'label': {'de': 'Instagram', 'en': 'Instagram'}, 'url': data['instagramUrl']})
    if data.get('telegramUrl'):
        links.append({'label': {'de': 'Telegram', 'en': 'Telegram'}, 'url': data['telegramUrl']})
    opp = data.get('opportunity')
    if isinstance(opp, dict) and opp.get('url'):
        lbl = loc(opp['label']) if opp.get('label') else {'de': 'Mehr erfahren', 'en': 'Learn more'}
        links.append({'label': lbl, 'url': opp['url']})
    item = {
        'slug': slug,
        'name': str(data.get('displayName') or data['name']).strip(),
        'category': str(data['category']).strip(),
        'desc': loc(data['description']),
        'links': links,
        'accent': ACCENTS[idx],
    }
    assert item['name'] and item['desc']['de'] and item['desc']['en'], f'Missing fields for {slug}'
    items.append(item)

assert len(items) == 11
OUT_JSON.write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('partners.json', len(items), f'{OUT_JSON.stat().st_size / 1024:.1f} KB')
