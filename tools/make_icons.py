"""Draw the pixel-art icon (the bathysphere on its cable in deep water) and
write ext/icons/*.png.

    python tools/make_icons.py
"""
from pathlib import Path
from PIL import Image

ART = [
    "aaaaaaackaaaaaaa",
    "aaaaaaackaaaaaaa",
    "bbbbbbbckbbbbbbb",
    "bbbbbbbckbbbbbbb",
    "bbbbbboooobbbbbb",
    "bbbbooooooooobbb",
    "bbbooooooooooobb",
    "dddoooggggooooddd"[:16],
    "dddoogggggggoodd",
    "dddooggggggwoodd",
    "ddddwwwwwwwwwddd",
    "dddddssssssssddd",
    "eeeeesssssssseee",
    "eeeeeeeyeeeeyeee",
    "eeeleeeeeeeeeeee",
    "eeeeeeeeeeleeeee",
]
COL = {
    'a': (40, 140, 190), 'b': (22, 82, 150), 'd': (20, 36, 96), 'e': (8, 10, 34),
    'c': (60, 66, 72), 'k': (30, 34, 40), 'o': (224, 118, 52), 'g': (110, 230, 255),
    'w': (232, 228, 220), 's': (84, 92, 102), 'y': (255, 236, 140), 'l': (90, 200, 255),
}
out = Path(__file__).resolve().parent.parent / 'ext' / 'icons'
out.mkdir(parents=True, exist_ok=True)
base = Image.new('RGBA', (16, 16))
for y, row in enumerate(ART):
    for x, ch in enumerate(row):
        base.putpixel((x, y), COL[ch] + (255,))
for size in (16, 32, 48, 128):
    base.resize((size, size), Image.NEAREST).save(out / f'icon{size}.png')
print('wrote', out)
