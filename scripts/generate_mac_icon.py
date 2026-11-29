"""Create build/icon.icns for the macOS app from the same AB artwork."""

import subprocess
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from generate_icons import draw_wordmark, gradient  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ICONSET = ROOT / "build" / "icon.iconset"
ICNS = ROOT / "build" / "icon.icns"

SIZES = [
    (16, "icon_16x16.png"),
    (32, "icon_16x16@2x.png"),
    (32, "icon_32x32.png"),
    (64, "icon_32x32@2x.png"),
    (128, "icon_128x128.png"),
    (256, "icon_128x128@2x.png"),
    (256, "icon_256x256.png"),
    (512, "icon_256x256@2x.png"),
    (512, "icon_512x512.png"),
    (1024, "icon_512x512@2x.png"),
]


def make_icon(size):
    image = gradient(256).resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    return draw_wordmark(image, size, text_ratio=0.42)


def main():
    ICONSET.mkdir(parents=True, exist_ok=True)
    for size, name in SIZES:
        make_icon(size).save(ICONSET / name)

    subprocess.run(["iconutil", "-c", "icns", str(ICONSET), "-o", str(ICNS)], check=True)
    print(f"Generated {ICNS}")


if __name__ == "__main__":
    main()
