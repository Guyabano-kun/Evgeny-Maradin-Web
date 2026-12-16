"""Apply a ChatGPT site-update request (the body of a GitHub issue) to the working tree.

Request format (plain text, any number of blocks):

    === FILE: content/articles/<key>.md ===
    ...full file content...
    === END FILE ===

    IMAGE: web/img/insights/<key>.webp <- https://github.com/user-attachments/assets/<id>

FILE blocks may write only content/articles/*.md, content/notes/*.md and
content/production-note.md. IMAGE lines download an image attached to the issue
(github.com/user-attachments or user-images.githubusercontent.com only) to
web/img/insights/...; tools/convert_images.py then converts it to WebP.
"""
import os, re, sys, urllib.request
from pathlib import PurePosixPath

body = os.environ.get("ISSUE_BODY", "").replace("\r\n", "\n")
TEXT_OK = re.compile(r"^content/(articles|notes)/[a-z0-9][a-z0-9-]*\.md$|^content/production-note\.md$")
IMG_OK = re.compile(r"^web/img/insights/[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)?\.(webp|png|jpe?g)$")
URL_OK = re.compile(r"^https://(github\.com/user-attachments/assets/|user-images\.githubusercontent\.com/|private-user-images\.githubusercontent\.com/)\S+$")

changes = []
for path, content in re.findall(r"^=== FILE: (\S+) ===\n(.*?)\n=== END FILE ===$", body, re.S | re.M):
    if not TEXT_OK.match(path) or ".." in PurePosixPath(path).parts:
        sys.exit(f"ERROR: not allowed to write {path} (allowed: content/articles/*.md, content/notes/*.md, content/production-note.md)")
    if path.startswith("content/articles/") and not content.startswith("---\n"):
        sys.exit(f"ERROR: {path} must start with front matter (---)")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(content.rstrip("\n") + "\n")
    changes.append(path)

for path, url in re.findall(r"^IMAGE:\s*(\S+)\s*<-\s*(\S+)\s*$", body, re.M):
    url = url.strip("()<>")
    if not IMG_OK.match(path) or not URL_OK.match(url):
        sys.exit(f"ERROR: image {path} <- {url}: path must be under web/img/insights/ and the URL a GitHub issue attachment")
    req = urllib.request.Request(url, headers={"User-Agent": "site-writer"})
    data = urllib.request.urlopen(req, timeout=60).read()
    base = os.path.splitext(path)[0]
    tmp = base + ".upload"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(tmp, "wb").write(data)
    from PIL import Image
    with Image.open(tmp) as im:
        im.convert("RGB").save(base + ".png")
    os.remove(tmp)
    changes.append(base + ".webp")

if not changes:
    sys.exit("ERROR: no '=== FILE: ... ===' blocks or 'IMAGE:' lines found")
print("\n".join(changes))
