"""Apply a ChatGPT site-update request (the body of a GitHub issue) to the working tree.

Request format (plain text, any number of blocks, applied in order):

    === FILE: <path> ===
    ...complete file content (creates or replaces the file)...
    === END FILE ===

    === EDIT: <path> ===
    <<<<<<< FIND
    exact existing text (must occur exactly once in the file)
    =======
    replacement text
    >>>>>>> REPLACE
    === END EDIT ===          (several FIND/REPLACE pairs may go in one EDIT block)

    DELETE: <path>

    IMAGE: <path under web/> <- https://github.com/user-attachments/assets/<id>

Any path in the repository may be written, except .git/ and .github/ (the workflows that
run this script). IMAGE downloads an image attached to the issue; PNG/JPEG under
web/img/insights/ are converted to WebP by tools/convert_images.py.
"""
import os, re, sys, urllib.request
from pathlib import PurePosixPath

body = os.environ.get("ISSUE_BODY", "").replace("\r\n", "\n")
URL_OK = re.compile(r"^https://(github\.com/user-attachments/(assets|files)/|user-images\.githubusercontent\.com/|private-user-images\.githubusercontent\.com/)\S+$")


def check(path):
    p = PurePosixPath(path)
    if p.is_absolute() or ".." in p.parts or not p.parts:
        sys.exit(f"ERROR: bad path {path}")
    if p.parts[0] in (".git", ".github"):
        sys.exit(f"ERROR: {path}: .git/ and .github/ cannot be changed through this route")
    return str(p)


changes = []
block = re.compile(
    r"^=== FILE: (?P<fp>\S+) ===\n(?P<fc>.*?)\n=== END FILE ===$"
    r"|^=== EDIT: (?P<ep>\S+) ===\n(?P<ec>.*?)\n=== END EDIT ===$"
    r"|^DELETE:\s*(?P<dp>\S+)\s*$"
    r"|^IMAGE:\s*(?P<ip>\S+)\s*<-\s*(?P<iu>\S+)\s*$",
    re.S | re.M)
for m in block.finditer(body):
    if m.group("fp"):
        path = check(m.group("fp"))
        if path.startswith("content/articles/") and not m.group("fc").startswith("---\n"):
            sys.exit(f"ERROR: {path} must start with front matter (---)")
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        open(path, "w", encoding="utf-8").write(m.group("fc").rstrip("\n") + "\n")
        changes.append(f"write  {path}")
    elif m.group("ep"):
        path = check(m.group("ep"))
        if not os.path.exists(path):
            sys.exit(f"ERROR: EDIT {path}: file does not exist")
        text = open(path, encoding="utf-8").read()
        pairs = re.findall(r"^<<<<<<< FIND\n(.*?)\n=======\n(.*?)\n?>>>>>>> REPLACE$", m.group("ec"), re.S | re.M)
        if not pairs:
            sys.exit(f"ERROR: EDIT {path}: no FIND/REPLACE pairs")
        for old, new in pairs:
            n = text.count(old)
            if n != 1:
                sys.exit(f"ERROR: EDIT {path}: FIND text occurs {n} times (must be exactly once):\n{old[:300]}")
            text = text.replace(old, new)
        open(path, "w", encoding="utf-8").write(text)
        changes.append(f"edit   {path} ({len(pairs)} change(s))")
    elif m.group("dp"):
        path = check(m.group("dp"))
        if not os.path.isfile(path):
            sys.exit(f"ERROR: DELETE {path}: no such file")
        os.remove(path)
        changes.append(f"delete {path}")
    else:
        path, url = check(m.group("ip")), m.group("iu").strip("()<>")
        if not path.startswith("web/") or not URL_OK.match(url):
            sys.exit(f"ERROR: IMAGE {path} <- {url}: path must be under web/ and the URL a GitHub issue attachment")
        data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "site-writer"}), timeout=60).read()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        base, ext = os.path.splitext(path)
        if path.startswith("web/img/insights/") and ext.lower() in (".webp", ".png", ".jpg", ".jpeg"):
            from io import BytesIO
            from PIL import Image
            with Image.open(BytesIO(data)) as im:   # saved as PNG, converted to WebP next
                im.convert("RGB").save(base + ".png")
            changes.append(f"image  {base}.webp")
        else:
            open(path, "wb").write(data)
            changes.append(f"image  {path}")

if not changes:
    sys.exit("ERROR: no FILE, EDIT, DELETE or IMAGE instructions found")
print("\n".join(changes))
