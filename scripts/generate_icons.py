"""Generate branded launcher and splash art for the AB Entertainment APK."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

RES = Path(__file__).resolve().parents[1] / "android" / "app" / "src" / "main" / "res"
FONT_PATH = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
FOREGROUND_DENSITIES = {
    "mdpi": 108,
    "hdpi": 162,
    "xhdpi": 216,
    "xxhdpi": 324,
    "xxxhdpi": 432,
}


def font(size):
    return ImageFont.truetype(FONT_PATH, size)


def gradient(size):
    scale = 4
    image = Image.new("RGB", (size * scale, size * scale))
    pixels = image.load()
    top = (17, 20, 32)
    bottom = (72, 38, 104)
    accent = (255, 107, 53)
    for y in range(size * scale):
        t = y / (size * scale - 1)
        for x in range(size * scale):
            dx = x / (size * scale - 1) - 0.5
            glow = max(0, 1 - ((dx * dx) / 0.12 + ((t - 0.85) ** 2) / 0.08))
            r = int(top[0] + (bottom[0] - top[0]) * t + accent[0] * glow * 0.35)
            g = int(top[1] + (bottom[1] - top[1]) * t + accent[1] * glow * 0.22)
            b = int(top[2] + (bottom[2] - top[2]) * t + accent[2] * glow * 0.2)
            pixels[x, y] = (min(r, 255), min(g, 255), min(b, 255))
    return image.resize((size, size), Image.Resampling.LANCZOS)


def draw_wordmark(image, size, text_ratio=0.42, fill=(255, 255, 255, 255), y_offset=0.0):
    draw = ImageDraw.Draw(image)
    label = "AB"
    text_size = int(size * text_ratio)
    font_obj = font(text_size)
    box = draw.textbbox((0, 0), label, font=font_obj)
    width = box[2] - box[0]
    height = box[3] - box[1]
    image_width, image_height = image.size
    x = (image_width - width) / 2 - box[0]
    y = (image_height - height) / 2 - box[1] + image_height * y_offset
    draw.text((x, y), label, font=font_obj, fill=fill)
    return image


def make_launcher(size, round_icon=False):
    image = gradient(size).convert("RGBA")
    draw_wordmark(image, size)
    if round_icon:
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
        image.putalpha(mask)
    return image


def make_foreground(size):
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw_wordmark(image, size, text_ratio=0.34, y_offset=-0.02)
    return image


def make_splash(width, height):
    scale = 3
    image = gradient(256).resize((width * scale, height * scale), Image.Resampling.LANCZOS)
    image = image.convert("RGBA")
    draw_wordmark(image, min(width, height) * scale, text_ratio=0.28, y_offset=-0.05)
    return image.resize((width, height), Image.Resampling.LANCZOS)


def main():
    for density, size in DENSITIES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        make_launcher(size).save(folder / "ic_launcher.png")
        make_launcher(size, round_icon=True).save(folder / "ic_launcher_round.png")

    for density, size in FOREGROUND_DENSITIES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        make_foreground(size).save(folder / "ic_launcher_foreground.png")

    background = RES / "values" / "ic_launcher_background.xml"
    background.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#080A0F</color>\n'
        '</resources>\n'
    )

    splash_sizes = {
        "drawable": (480, 800),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder_name, (width, height) in splash_sizes.items():
        folder = RES / folder_name
        folder.mkdir(parents=True, exist_ok=True)
        make_splash(width, height).save(folder / "splash.png")

    print(f"Generated icons in {RES}")


if __name__ == "__main__":
    main()
