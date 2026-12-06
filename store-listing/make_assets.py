from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

root = Path(r"E:\5th Semester\Mobile App Development\App Project")
src_dir = root / "WhatsApp Unknown 2026-12-06 at 10.07.30 PM"
out = root / "store-listing"
out.mkdir(exist_ok=True)

brand_path = out / "source-brand.jpg"
if not brand_path.exists():
    brand_path = Path(
        r"C:\Users\User\.cursor\projects\e-5th-Semester-Mobile-App-Development-App-Project\assets\Gemini_Generated_Image_sl3egmsl3egmsl3e-cf4db6f7-1351-4839-833f-a37d572929c8.jpg"
    )

cream = (247, 244, 245)
maroon = (92, 24, 54)
maroon_deep = (63, 15, 36)

brand = Image.open(brand_path).convert("RGB")


def load_font(paths, size):
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def center_crop_square(img: Image.Image) -> Image.Image:
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    return img.crop((left, top, left + side, top + side))


# 1) App icon 512x512 from brand photo
icon = center_crop_square(brand).resize((512, 512), Image.Resampling.LANCZOS)
icon.save(out / "icon-512.png", "PNG")
print("Wrote icon-512.png from brand photo")

# 2) Feature graphic 1024x500 using brand photo
fg = Image.new("RGB", (1024, 500), cream)

# Place brand art on left, cover-cropped into a 500x500 area then blend
left_art = center_crop_square(brand).resize((500, 500), Image.Resampling.LANCZOS)
fg.paste(left_art, (0, 0))

# Soft fade from art into cream on the right of the art
fade = Image.new("RGBA", (180, 500), (0, 0, 0, 0))
fd = ImageDraw.Draw(fade)
for x in range(180):
    a = int(255 * (x / 179))
    fd.line([(x, 0), (x, 499)], fill=(*cream, a))
fg_rgba = fg.convert("RGBA")
fg_rgba.paste(fade, (320, 0), fade)

# Soft maroon accent blobs on far right
blob = Image.new("RGBA", (1024, 500), (0, 0, 0, 0))
bd = ImageDraw.Draw(blob)
bd.ellipse((720, -140, 1180, 340), fill=(*maroon, 24))
bd.ellipse((780, 260, 1200, 640), fill=(*maroon, 16))
fg_rgba = Image.alpha_composite(fg_rgba, blob)

draw = ImageDraw.Draw(fg_rgba)
font_bold = [
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\segoeuib.ttf",
]
font_reg = [
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
]
title_font = load_font(font_bold, 70)
sub_font = load_font(font_reg, 28)
tag_font = load_font(font_bold, 24)

# Text on the cream right side
draw.text((520, 145), "Hifazat", fill=maroon_deep, font=title_font)
draw.text((520, 230), "Personal safety guardian", fill=(107, 90, 98), font=sub_font)
draw.rounded_rectangle((520, 300, 930, 358), radius=22, fill=maroon)
draw.text((545, 314), "Shake to alert contacts", fill=(255, 255, 255), font=tag_font)

fg_rgba.convert("RGB").save(out / "feature-graphic-1024x500.png", "PNG")
print("Wrote feature-graphic-1024x500.png from brand photo")

# Also export a clean full-bleed brand feature (no text) as alternate
bleed = Image.new("RGB", (1024, 500), cream)
# cover-fit brand into 1024x500
bw, bh = brand.size
scale = max(1024 / bw, 500 / bh)
nw, nh = int(bw * scale), int(bh * scale)
fitted = brand.resize((nw, nh), Image.Resampling.LANCZOS)
ox, oy = (1024 - nw) // 2, (500 - nh) // 2
bleed.paste(fitted, (ox, oy))
bleed.save(out / "feature-graphic-brand-only-1024x500.png", "PNG")
print("Wrote feature-graphic-brand-only-1024x500.png")

# 3) Phone screenshots
shots = sorted(src_dir.glob("*.jpeg"))
by_name = {p.name: p for p in shots}
preferred = [
    "WhatsApp Image 2026-12-06 at 9.32.50 PM.jpeg",
    "WhatsApp Image 2026-12-06 at 9.32.49 PM (1).jpeg",
    "WhatsApp Image 2026-12-06 at 9.32.49 PM.jpeg",
]
ordered = []
for name in preferred:
    if name in by_name:
        ordered.append(by_name[name])
for p in shots:
    if p not in ordered:
        ordered.append(p)

labels = [
    "01-home-monitoring-off",
    "02-protection-on",
    "03-emergency-contacts",
]
target_w, target_h = 1080, 2340

for i, shot in enumerate(ordered):
    img = Image.open(shot).convert("RGB")
    scale = min(target_w / img.width, target_h / img.height)
    nw, nh = int(img.width * scale), int(img.height * scale)
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (target_w, target_h), cream)
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2))
    name = labels[i] if i < len(labels) else f"0{i+1}-screenshot"
    canvas.save(out / f"phone-{name}.png", "PNG")
    print(f"Wrote phone-{name}.png")

print("\nDONE")
for p in sorted(out.iterdir()):
    if p.suffix.lower() in {".png", ".jpg", ".jpeg"}:
        im = Image.open(p)
        print(f"  {p.name}: {im.size[0]}x{im.size[1]}")
