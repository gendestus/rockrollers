"""Turns the source art in assets/ into game-ready files in public/art/.

Source files are never modified. Re-run after changing any art:
    python tools/build_assets.py
Needs Pillow and numpy.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT = ROOT / "public" / "art"
OUT.mkdir(parents=True, exist_ok=True)

# Pixels fainter than this are leftover haze from background removal.
HAZE_ALPHA = 24


def load(name: str) -> Image.Image:
    im = Image.open(SRC / name).convert("RGBA")
    a = np.array(im)
    a[a[..., 3] <= HAZE_ALPHA] = 0
    return Image.fromarray(a)


def trim(im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Crops to `box`, then tightens to the solid pixels inside it."""
    region = im.crop(box)
    solid = np.array(region)[..., 3] > 60
    ys, xs = np.where(solid)
    return region.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def save(im: Image.Image, name: str) -> None:
    im.save(OUT / name, optimize=True)
    print(f"  {name:28s} {im.width}x{im.height}")


def scaled(im: Image.Image, width: int) -> Image.Image:
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


print("boulder")
boulder = load("boulder_no_moss.png")
solid = np.array(boulder)[..., 3] > 128
ys, xs = np.where(solid)
cx, cy = xs.mean(), ys.mean()
reach = float(np.hypot(xs - cx, ys - cy).max()) + 6
mean_radius = float(np.sqrt(solid.sum() / np.pi))
# Square crop centred on the rock's centre of area, so it spins about the right point.
square = boulder.crop((round(cx - reach), round(cy - reach), round(cx + reach), round(cy + reach)))
save(square.resize((320, 320), Image.LANCZOS), "boulder.png")
print(f"  draw size = collider diameter x {reach / mean_radius:.3f}")

print("boss")
boss = load("boss.png")
bbox = boss.getbbox()
save(scaled(boss.crop(bbox), 820), "boss.png")
print(f"  source bbox {bbox}")

print("trees")
trees = load("tree_spritesheet.png")
for name, box in {
    "tree_large": (20, 10, 420, 600),
    "tree_medium": (450, 170, 765, 600),
    "tree_small": (795, 280, 1010, 600),
    "shrub": (1055, 295, 1430, 600),
    "tree_stump": (425, 840, 785, 1040),
    "tree_top": (830, 725, 1430, 1040),
}.items():
    save(trim(trees, box), f"{name}.png")

print("buildings")
houses = load("house_spritesheet.png")
rows = {"cottage": (8, 243), "tall_house": (247, 527), "barn": (531, 733), "tower": (737, 1080)}
cols = {"intact": (115, 445), "damaged": (520, 880), "rubble": (895, 1315)}
for building, (y0, y1) in rows.items():
    for state, (x0, x1) in cols.items():
        save(trim(houses, (x0, y0, x1, y1)), f"{building}_{state}.png")

print("effects and terrain")
save(load("rolling_dust_cloud_spritesheet.png"), "dust.png")

grass = load("grass_layer.png")
solid = np.array(grass)[..., 3] > 128
rows_used = np.where(solid.any(axis=1))[0]
# The strip repeats every 1086 px; keep one repeat at half size.
strip = grass.crop((0, int(rows_used.min()) - 2, 1086, int(rows_used.max()) + 3))
save(strip.resize((543, round(strip.height / 2)), Image.LANCZOS), "grass.png")

# The rock texture repeats every 768 px across and 767 px down, so one repeat tiles cleanly.
rock = Image.open(SRC / "rock_texture.png").convert("RGB").crop((0, 0, 768, 767))
save(rock, "rock.png")

backdrop = Image.open(SRC / "backdrop.png").convert("RGB")
backdrop.save(OUT / "backdrop.jpg", quality=88, optimize=True)
print(f"  {'backdrop.jpg':28s} {backdrop.width}x{backdrop.height}")

title = load("title.png")
save(scaled(title.crop(title.getbbox()), 900), "title.png")

total = sum(p.stat().st_size for p in OUT.iterdir())
print(f"\n{len(list(OUT.iterdir()))} files, {total / 1e6:.1f} MB")
