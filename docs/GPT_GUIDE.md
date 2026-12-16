# Working on evgenymaradin.com with ChatGPT

Backup route for site updates when Claude is not available. ChatGPT prepares a **request**: new files,
edits or deletions anywhere in the site.
The owner pastes it into a new GitHub issue; a GitHub workflow applies it, rebuilds the site
and publishes it. Nothing reaches the site any other way from ChatGPT.

Repository (public): https://github.com/Guyabano-kun/Evgeny-Maradin-Web
Raw files: `https://raw.githubusercontent.com/Guyabano-kun/Evgeny-Maradin-Web/main/<path>`

## What this route can change

Any file in the repository, except `.git/` and `.github/` (the publishing workflows themselves).
After every request the site is rebuilt with `tools/build_site.py`; if the build fails, nothing is published.

Where things live (read the files before changing them; `README.md` has the full map):

| What | File | Notes |
|---|---|---|
| Articles | `content/articles/<key>.md` | One file per article (format below) |
| Short notes | `content/notes/<key>.md` | |
| Monthly production note | `content/production-note.md` | |
| Home, Cases, Advisory, About texts, case pages, article list, SEO titles | `tools/build_site.py` | Data at the top of the script (`CASES`, `ARTICLES`, `ORDER`, `ART_SEO`, `SERVICES`, `TIMELINE`, `SEO`). Change with EDIT blocks |
| Design | `web/style.css`, `web/lightbox.js` | |
| Contact form | `web/contact.js`, `web/functions/api/contact.js` | Careful: e-mail and spam filter |
| Interactive models | `web/models/*`, `web/insights/<key>/model/index.html` | Hand-made HTML files |
| Redirects, headers | `web/_redirects`, `web/_headers` | |
| Images | `web/img/...` | Via IMAGE lines |

**Do not edit generated pages** (`web/index.html`, `web/cases/*/index.html`, `web/insights/*/index.html`
except `/model/`, `web/about/`, `web/advisory/`, `web/contact/`, `web/sitemap.xml`, `tools/lastmod.json`):
the build overwrites them. Change `tools/build_site.py` or the `content/` file instead.

## How to publish

1. ChatGPT writes the request (format below) as one code block.
2. The owner opens https://github.com/Guyabano-kun/Evgeny-Maradin-Web/issues/new
   - **Title:** `CHATGPT_WRITE <short description>` (must start with `CHATGPT_WRITE`).
   - **Body:** the request. Images: drag them into the body; GitHub inserts a link
     `https://github.com/user-attachments/assets/...`; put that link into the matching `IMAGE:` line.
3. Submit. In 1–3 minutes the workflow closes the issue with "Published" and the list of changed
   files, and Cloudflare updates the site 1–2 minutes later.
   If something is wrong it **comments with the error and changes nothing**. Fix the request and open a new issue.

Only issues opened by the owner's account are processed. An issue body holds at most about 65,000
characters: for big files use EDIT blocks, or split the work into several issues.

## Request format

```
=== FILE: content/articles/<key>.md ===
<the complete file content: creates the file or replaces it entirely>
=== END FILE ===

=== EDIT: tools/build_site.py ===
<<<<<<< FIND
exact text copied from the current file (must occur exactly once)
=======
new text
>>>>>>> REPLACE
<<<<<<< FIND
another exact fragment
=======
its replacement
>>>>>>> REPLACE
=== END EDIT ===

DELETE: web/img/insights/old-picture.webp

IMAGE: web/img/insights/<key>.webp <- https://github.com/user-attachments/assets/<id>
IMAGE: web/img/insights/<key>/fig1.webp <- https://github.com/user-attachments/assets/<id>
```

- Instructions are applied in order; several of each kind may go in one request.
- **EDIT** is the safe way to change large files. Copy FIND text exactly from the current file
  (raw URL above), including spaces and line breaks; keep each FIND short but unique.
- `<key>`: lowercase latin letters, digits and hyphens, e.g. `oman-gas-2027`. It becomes the URL
  `https://evgenymaradin.com/insights/<key>/`. **Never change the key of a published article**
  (links on LinkedIn would break); if a URL must change, add a 301 line to `web/_redirects`.
- Images under `web/img/insights/` are converted to WebP (max 1600 px wide). Cover: `web/img/insights/<key>.webp`,
  16:9 (1600x900 is ideal). Figures: `web/img/insights/<key>/fig1.webp`, `fig2.webp`, ...

## Article file

```
---
title: "Full Article Title As Published"
date: 2026-12-20
tag: Philippines · Power system
summary: One or two sentences for the article card and Google, at most 160 characters.
seo_title: Short Search Title
seo_description: Search description, at most 160 characters.
url:
keywords: keyword one, keyword two
---

:::glance
- **Fact:** 3–5 key facts, each one line, all taken from the article itself.
:::

First paragraph...

### Section heading

Paragraph with a [linked source](https://example.com/).

![Alt text describing the chart and its numbers](/img/insights/<key>/fig1.webp)
*Caption under the figure.*
```

Required: `title`, `date` (YYYY-MM-DD), `tag` ("Region · Topic"), `summary` (≤ 160 characters).
Optional: `seo_title` (**≤ 48 characters**, the site adds " | Evgeny Maradin"), `seo_description` (≤ 160),
`url` (the LinkedIn post, if any), `keywords`. If the title is longer than 48 characters, give a `seo_title`,
or the build fails.

Body: Markdown (`###` headings, lists, links, bold, `![alt](src)` plus an italic caption line).
Optional blocks the site styles:

- Key facts box: `:::glance` ... `:::` (a list inside).
- Link to an interactive model:
  `<div class="model-cta"><p><b>Interactive model.</b> What it shows.</p><a class="button primary" href="/insights/<key>/model/">Open the model</a></div>`
- Table:
  `<figure class="exhibit"><figcaption><b>Table 1. Title.</b> One-line explanation.</figcaption><div class="exhibit-scroll"><table><thead><tr><th>..</th></tr></thead><tbody><tr><th scope="row">..</th><td>..</td></tr></tbody></table></div><p class="exhibit-note">Sources.</p></figure>`
- Calculation note: `### Calculation note` and a list.

The site adds the title, date, reading time, cover, the "Book a call" block and related articles itself.

## Owner rules (always)

1. **Facts only from the owner** or from linked public sources. Do not invent numbers, clients, roles,
   dates or outcomes. Mark estimates as estimates and derived numbers as derived.
2. **No closing engagement question and no "Your experience" block** on the site
   (questions to readers belong in the LinkedIn post only). No hashtags or sign-off lines on the site.
3. Never state his number of years of experience. Availability: "available immediately".
4. Salym Petroleum Development was a Shell JV only until March 2023. No "PMC" wording.
5. Network models case (Salym): he did not build the original GAP models; he validated and extended them
   into the complete field-wide model and was flow assurance TA2. Never "built from scratch".
6. Site text in English (UK spelling as in existing articles); talk to the owner in Russian.

## LinkedIn

Give the owner the LinkedIn teaser only **after** the site shows the article. Before posting, he checks
the link in https://www.linkedin.com/post-inspector/ (the cover must appear). Links go with a trailing slash:
`https://evgenymaradin.com/insights/<key>/`.
