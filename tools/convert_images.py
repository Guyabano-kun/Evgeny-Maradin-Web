"""Convert PNG/JPEG images under web/img/insights/ to WebP (max 1600 px wide) and remove the originals.

Used by the ChatGPT writer and site-build workflows, so images uploaded through GitHub
(phone or browser) end up in the format the site expects: covers are web/img/insights/<key>.webp,
in-article images web/img/insights/<key>/figN.webp.
"""
import os, sys
from PIL import Image, ImageOps

root = sys.argv[1] if len(sys.argv) > 1 else "web/img/insights"
done = []
for dp, _, files in os.walk(root):
    for f in files:
        base, ext = os.path.splitext(f)
        if ext.lower() not in (".png", ".jpg", ".jpeg"):
            continue
        src = os.path.join(dp, f)
        dst = os.path.join(dp, base + ".webp")
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        if im.width > 1600:
            im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
        im.save(dst, "WEBP", quality=84)
        os.remove(src)
        done.append(dst)
print("\n".join(done) if done else "no images to convert")
