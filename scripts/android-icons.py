#!/usr/bin/env python3
"""Draws the Android launcher icon and launch screen from the game's own icon art.

    python scripts/android-icons.py

Reads   icons/icon-512.png            the square icon
        icons/icon-maskable-512.png   the same art with room around it (used when it exists)
Writes  android/app/src/main/res/mipmap-*/ic_launcher*.png      launcher icon, every screen density
        android/app/src/main/res/drawable*/splash.png           launch screen, sideways and upright
        android/app/src/main/res/values/ic_launcher_background.xml

Needs Pillow. Run it again whenever the icon art changes; the Android build also runs it.
If icons/icon-512.png is missing it draws a plain placeholder and says so.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICON = os.path.join(ROOT, "icons", "icon-512.png")
MASKABLE = os.path.join(ROOT, "icons", "icon-maskable-512.png")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

BACKGROUND = (7, 8, 10)  # the game's loading screen, also game_background in values/colors.xml
DENSITIES = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
LEGACY_DP = 48  # launcher icon before adaptive icons
ADAPTIVE_DP = 108  # adaptive icon layer; launchers show the middle 72dp and promise the middle 66dp
VIEWPORT_DP = 72
SAFE_DP = 66
MASKABLE_SAFE = 0.8  # a web "maskable" icon promises its middle 80 percent
SPLASH = {
    "drawable": (480, 320),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
}
SPLASH_ICON = 0.42  # icon width as a share of the screen's short side


def placeholder(size, inset):
    """A plain stand-in: dark square, yellow platform stripe, the letters AR."""
    img = Image.new("RGB", (size, size), (12, 13, 15))
    d = ImageDraw.Draw(img)
    a, b = int(size * inset), int(size * (1 - inset))
    stripe = max(4, (b - a) // 12)
    d.rectangle((a, b - stripe * 2, b, b - stripe), fill=(252, 204, 10))
    try:
        font = ImageFont.load_default(size=(b - a) // 2)
        box = d.textbbox((0, 0), "AR", font=font)
        d.text(((size - (box[2] - box[0])) // 2 - box[0], (size - (box[3] - box[1])) // 2 - box[1] - stripe), "AR", font=font, fill=(241, 239, 232))
    except Exception:
        d.rectangle((a + (b - a) // 4, a + (b - a) // 4, b - (b - a) // 4, b - stripe * 4), outline=(241, 239, 232), width=stripe)
    return img


def opaque(img):
    """Flattens any see-through pixels onto the game's dark background."""
    img = img.convert("RGBA")
    base = Image.new("RGBA", img.size, BACKGROUND + (255,))
    base.alpha_composite(img)
    return base.convert("RGB")


def masked(img, size, shape):
    """Resizes to size x size and cuts the corners: 'round' or 'squircle'."""
    big = img.resize((size * 4, size * 4), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", big.size, 0)
    d = ImageDraw.Draw(mask)
    if shape == "round":
        d.ellipse((0, 0, big.width - 1, big.height - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, big.width - 1, big.height - 1), radius=int(big.width * 0.2), fill=255)
    big.putalpha(mask)
    return big.resize((size, size), Image.LANCZOS)


def extended(img, canvas, inner):
    """Puts img, scaled to inner px, in the middle of a canvas px square and carries its edge colors out to the rim."""
    img = img.resize((inner, inner), Image.LANCZOS)
    near = (canvas - inner) // 2
    far = canvas - inner - near
    out = Image.new("RGB", (canvas, canvas), BACKGROUND)
    out.paste(img, (near, near))
    last = inner - 1
    if near:
        out.paste(img.crop((0, 0, 1, inner)).resize((near, inner), Image.NEAREST), (0, near))
        out.paste(img.crop((0, 0, inner, 1)).resize((inner, near), Image.NEAREST), (near, 0))
        out.paste(img.getpixel((0, 0)), (0, 0, near, near))
    if far:
        out.paste(img.crop((last, 0, inner, inner)).resize((far, inner), Image.NEAREST), (near + inner, near))
        out.paste(img.crop((0, last, inner, inner)).resize((inner, far), Image.NEAREST), (near, near + inner))
        out.paste(img.getpixel((last, last)), (near + inner, near + inner, canvas, canvas))
    if near and far:
        out.paste(img.getpixel((last, 0)), (near + inner, 0, canvas, near))
        out.paste(img.getpixel((0, last)), (0, near + inner, near, canvas))
    return out


def adaptive_layer(maskable, any_icon, canvas):
    """The 108dp adaptive foreground at canvas px: opaque, the art sized so no launcher shape cuts into it."""
    if maskable is not None:
        # The maskable icon's promised middle 80 percent lands exactly on the launcher's promised middle 66dp.
        inner = round(canvas * (SAFE_DP / MASKABLE_SAFE) / ADAPTIVE_DP)
        return extended(maskable, canvas, inner)
    # No maskable art: show the whole square icon in the 72dp window (a round launcher trims its corners).
    return extended(any_icon, canvas, round(canvas * VIEWPORT_DP / ADAPTIVE_DP))


def badge(layer, size):
    """How the icon looks on a launcher with round icons: the middle 72dp of the adaptive layer, cut round."""
    c = layer.width
    v = round(c * VIEWPORT_DP / ADAPTIVE_DP)
    o = (c - v) // 2
    return masked(layer.crop((o, o, o + v, o + v)), size, "round")


def save(img, *parts):
    path = os.path.join(RES, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    return path


def main():
    real = os.path.isfile(ICON)
    if real:
        any_icon = opaque(Image.open(ICON))
        maskable = opaque(Image.open(MASKABLE)) if os.path.isfile(MASKABLE) else None
        source = "icons/icon-512.png" + (" + icons/icon-maskable-512.png" if maskable is not None else " (no maskable icon, corners may be trimmed on round launchers)")
    else:
        any_icon = placeholder(512, 0.14)
        maskable = placeholder(512, 0.26)
        source = "PLACEHOLDER (icons/icon-512.png not found)"

    written = 0
    for name, scale in DENSITIES.items():
        legacy = round(LEGACY_DP * scale)
        save(masked(any_icon, legacy, "squircle"), "mipmap-" + name, "ic_launcher.png")
        save(masked(any_icon, legacy, "round"), "mipmap-" + name, "ic_launcher_round.png")
        save(adaptive_layer(maskable, any_icon, round(ADAPTIVE_DP * scale)), "mipmap-" + name, "ic_launcher_foreground.png")
        written += 3

    # Never seen while the foreground layer is opaque, but it must exist: the average color of the art's rim.
    rim_src = (maskable if maskable is not None else any_icon).resize((64, 64), Image.LANCZOS)
    rim = [rim_src.getpixel((x, y)) for x in range(64) for y in range(64) if x in (0, 63) or y in (0, 63)]
    r, g, b = (sum(p[i] for p in rim) // len(rim) for i in range(3))
    path = os.path.join(RES, "values", "ic_launcher_background.xml")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#%02X%02X%02X</color>\n</resources>\n' % (r, g, b))
    written += 1

    big_layer = adaptive_layer(maskable, any_icon, 1296)
    for folder, (w, h) in SPLASH.items():
        size = round(min(w, h) * SPLASH_ICON)
        screen = Image.new("RGB", (w, h), BACKGROUND)
        mark = badge(big_layer, size)
        screen.paste(mark, ((w - size) // 2, (h - size) // 2), mark)
        save(screen, folder, "splash.png")
        written += 1

    print("android-icons: %d files written under android/app/src/main/res from %s" % (written, source))
    if not real:
        print("android-icons: WARNING: this is placeholder art, not the game's icon")
    return 0


if __name__ == "__main__":
    sys.exit(main())
