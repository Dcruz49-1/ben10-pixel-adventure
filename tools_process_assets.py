from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
ORIGINAL = ROOT / "assets" / "original"
OUT = ROOT / "assets" / "processed"
OUT.mkdir(parents=True, exist_ok=True)


def trim_alpha(img, pad=2):
    alpha = img.getchannel("A")
    box = alpha.getbbox()
    if not box:
        return img
    x1, y1, x2, y2 = box
    x1 = max(0, x1 - pad)
    y1 = max(0, y1 - pad)
    x2 = min(img.width, x2 + pad)
    y2 = min(img.height, y2 + pad)
    return img.crop((x1, y1, x2, y2))


def remove_small_components(img, min_pixels=90):
    img = img.convert("RGBA")
    pix = img.load()
    w, h = img.size
    seen = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if seen[y][x] or pix[x, y][3] == 0:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            cells = []
            while stack:
                cx, cy = stack.pop()
                cells.append((cx, cy))
                for nx in (cx - 1, cx, cx + 1):
                    for ny in (cy - 1, cy, cy + 1):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and pix[nx, ny][3] > 0:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
            if len(cells) < min_pixels:
                for cx, cy in cells:
                    r, g, b, _ = pix[cx, cy]
                    pix[cx, cy] = (r, g, b, 0)
    return trim_alpha(img)


def flood_remove_from_edges(img, tolerance=12, seed_limit=32):
    img = img.convert("RGBA")
    pix = img.load()
    w, h = img.size
    seeds = []
    for x in range(w):
        seeds.append((x, 0))
        seeds.append((x, h - 1))
    for y in range(h):
        seeds.append((0, y))
        seeds.append((w - 1, y))
    bg = []
    for x, y in seeds:
        r, g, b, a = pix[x, y]
        if a > 0 and len(bg) < seed_limit:
            bg.append((r, g, b))
    if not bg:
        return img
    seen = [[False] * w for _ in range(h)]
    stack = seeds[:]
    while stack:
        x, y = stack.pop()
        if not (0 <= x < w and 0 <= y < h) or seen[y][x]:
            continue
        seen[y][x] = True
        r, g, b, a = pix[x, y]
        if a == 0:
            continue
        matches = any(abs(r - br) <= tolerance and abs(g - bgc) <= tolerance and abs(b - bb) <= tolerance for br, bgc, bb in bg)
        if not matches:
            continue
        pix[x, y] = (r, g, b, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return trim_alpha(remove_small_components(img, 70), 1)


def tint_image(img, tint):
    img = img.convert("RGBA")
    pix = img.load()
    tr, tg, tb = tint
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = pix[x, y]
            if a == 0:
                continue
            # Preserve black outlines and white highlights; tint green body pixels.
            if g > r + 12 and g > b + 8 and g > 50:
                mix = 0.58
                pix[x, y] = (int(r * (1 - mix) + tr * mix), int(g * (1 - mix) + tg * mix), int(b * (1 - mix) + tb * mix), a)
    return img


def make_transparent(img, bg_test):
    img = img.convert("RGBA")
    pix = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = pix[x, y]
            if a and bg_test(r, g, b):
                pix[x, y] = (r, g, b, 0)
    return remove_small_components(trim_alpha(img))


def save_crop(source, box, name, bg_test):
    img = Image.open(source).convert("RGBA").crop(box)
    img = make_transparent(img, bg_test)
    img.save(OUT / name)


ben_bg = lambda r, g, b: max(r, g, b) - min(r, g, b) < 20 and 90 <= r <= 225 and not (r > 232 and g > 232 and b > 232)
villain_bg = lambda r, g, b: (
    45 <= r <= 125
    and 50 <= g <= 140
    and 45 <= b <= 120
    and abs(r - b) < 40
    and g >= r - 8
)

ben = make_transparent(Image.open(ORIGINAL / "ben.png"), ben_bg)
ben.save(OUT / "ben.png")

omni = flood_remove_from_edges(Image.open(ORIGINAL / "omnitrix.webp"), 8)
omni = trim_alpha(omni.resize((194, 192), Image.Resampling.NEAREST), 0)
omni.save(OUT / "omnitrix.png")

alien_sheet = ORIGINAL / "aliens_clean.png" if (ORIGINAL / "aliens_clean.png").exists() else ORIGINAL / "aliens.png"
alien_crops = [
    ((88, 72, 229, 160), "alien_fuerte.png"),
    ((236, 0, 392, 160), "alien_resistente.png"),
    ((443, 30, 581, 156), "alien_veloz.png"),
    ((16, 176, 144, 311), "alien_agil.png"),
    ((592, 160, 688, 320), "alien_fuego.png"),
]
for box, name in alien_crops:
    img = Image.open(alien_sheet).convert("RGBA").crop(box)
    flood_remove_from_edges(img, 2).save(OUT / name)

villain_sheet = ORIGINAL / "villains.png"
villain_crops = [
    ((5, 60, 131, 192), "boss_1.png"),
    ((140, 12, 261, 192), "boss_2.png"),
    ((269, 57, 368, 186), "boss_3.png"),
]
for box, name in villain_crops:
    save_crop(villain_sheet, box, name, villain_bg)

minion_source = ORIGINAL / "minion_croc.png"
if minion_source.exists():
    minion = flood_remove_from_edges(Image.open(minion_source), 18)
    minion = trim_alpha(minion)
    scale = 220 / minion.width
    minion = minion.resize((220, max(1, int(minion.height * scale))), Image.Resampling.NEAREST)
    minion.save(OUT / "minion_basic.png")
    tint_image(minion.copy(), (190, 220, 54)).save(OUT / "minion_fast.png")
    tint_image(minion.copy(), (20, 118, 64)).save(OUT / "minion_ranged.png")
    big = tint_image(minion.copy(), (76, 168, 64))
    big.save(OUT / "minion_tank.png")

print("Assets procesados en", OUT)
