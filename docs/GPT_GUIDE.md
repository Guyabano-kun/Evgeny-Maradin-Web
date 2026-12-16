# Working on evgenymaradin.com with ChatGPT

Backup route for site updates when Claude is not available. ChatGPT prepares a **request**.
The owner pastes it into a new GitHub issue; a GitHub workflow applies it, rebuilds the site
and publishes it. Nothing reaches the site any other way from ChatGPT.

Repository (public): https://github.com/Guyabano-kun/Evgeny-Maradin-Web
Raw files: `https://raw.githubusercontent.com/Guyabano-kun/Evgeny-Maradin-Web/main/<path>`

## What this route can change

| Can | Cannot (ask Claude, or edit by hand) |
|---|---|
| Add a new article: `content/articles/<key>.md` | Page layout, design, CSS, navigation |
| Edit an existing article (send the **whole** file) | Cases, About, Advisory, home page texts (they live in `tools/build_site.py`) |
| Add short notes: `content/notes/<key>.md` | Interactive models (`web/models/`, `web/insights/*/model/`) |
| Update the production note: `content/production-note.md` | Redirects, headers, contact form, e-mail |
| Add images (cover, figures) attached to the issue | Deleting pages |

## How to publish

1. ChatGPT writes the request (format below) as one code block.
2. The owner opens https://github.com/Guyabano-kun/Evgeny-Maradin-Web/issues/new
   - **Title:** `CHATGPT_WRITE <short description>` (must start with `CHATGPT_WRITE`).
   - **Body:** the request. Images: drag them into the body; GitHub inserts a link
     `https://github.com/user-attachments/assets/...`; put that link into the matching `IMAGE:` line.
3. Submit. In 1–3 minutes the workflow closes the issue with "Published" and the list of changed
   files, and Cloudflare updates the site 1–2 minutes later.
   If something is wrong it **comments with the error and changes nothing**. Fix the request and open a new issue.

Only issues opened by the owner's account are processed.

## Request format

```
=== FILE: content/articles/<key>.md ===
<the complete file content>
=== END FILE ===

IMAGE: web/img/insights/<key>.webp <- https://github.com/user-attachments/assets/<id>
IMAGE: web/img/insights/<key>/fig1.webp <- https://github.com/user-attachments/assets/<id>
```

- Several FILE blocks and IMAGE lines may go in one request.
- `<key>`: lowercase latin letters, digits and hyphens, e.g. `oman-gas-2027`. It becomes the URL
  `https://evgenymaradin.com/insights/<key>/`. **Never change the key of a published article**
  (links on LinkedIn would break).
- A FILE block replaces the whole file. To edit an article, first read the current file from the raw URL,
  then send the full corrected file, never a fragment.
- Images are converted to WebP automatically (max 1600 px wide). Cover: `web/img/insights/<key>.webp`,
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
