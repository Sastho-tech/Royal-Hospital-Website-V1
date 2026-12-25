"""Creates small WebP copies of the website's photos.

The originals in client/public/assets stay as they are. Copies go to
client/public/assets/optimized, and client/src/data/imageVariants.json lists
them for the <Img> component. Run after adding or replacing a photo:

    pip install pillow
    python3 scripts/optimize-images.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "client/public/assets"
OUTPUT = ASSETS / "optimized"
MANIFEST = ROOT / "client/src/data/imageVariants.json"
WIDTHS = (400, 800, 1200)

variants = {}
for source in sorted(ASSETS.rglob("*")):
    if source.suffix.lower() not in {".png", ".jpg", ".jpeg"} or OUTPUT in source.parents:
        continue
    image = Image.open(source)
    if image.mode == "RGBA" and image.getchannel("A").getextrema()[0] == 255:
        image = image.convert("RGB")
    # The largest copy is the full-size photo, or 1200 px for bigger ones
    largest = min(image.width, WIDTHS[-1])
    widths = [w for w in WIDTHS if w < largest * 0.9] + [largest]
    relative = source.relative_to(ASSETS)
    for width in widths:
        target = OUTPUT / relative.with_name(f"{relative.stem}-{width}.webp")
        target.parent.mkdir(parents=True, exist_ok=True)
        height = round(image.height * width / image.width)
        copy = image if width == image.width else image.resize((width, height), Image.LANCZOS)
        # Portraits are small already, so keep more detail in them
        copy.save(target, "WEBP", quality=86 if image.width < 500 else 76, method=6)
    variants[f"/assets/{relative.as_posix()}"] = widths

MANIFEST.parent.mkdir(parents=True, exist_ok=True)
MANIFEST.write_text(json.dumps(variants, indent=2) + "\n")
