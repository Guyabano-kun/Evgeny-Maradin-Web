---
name: maradin-site
description: Build, update, check and publish Evgeny Maradin's website (evgenymaradin.com, this repo). Use for any change to the site - adding a LinkedIn article, adding or editing a case, CV/education/experience facts, SEO titles, the social preview image, the production-data note, design or mobile fixes, indexing, testing the site on phone and desktop. Triggers include "сайт", "добавь статью на сайт", "актуализируй сайт", "добавь кейс", "проверь сайт на телефоне", "SEO", "site", "case", "article".
---

# Evgeny Maradin's website

Static personal site of an upstream oil & gas engineer (FEL, Pre-FEED, brownfield) looking for roles and advisory work. Every visitor is a potential employer or client, so facts must be exact and the site must work on a phone.

The owner writes in Russian: answer in Russian, short, with what changed and the PR link. Code, commits, PRs and site text are in English.

## Repo map (details in README.md)

- `tools/build_site.py` generates almost every page into `web/`. Content is data in the script:
  `CASES` (case pages; optional chart per case in `FIGURES[slug]`), `ARTICLES` + `ORDER` (insights, newest first), `ART_SEO`, `MODELS`, `SERVICES`, `TIMELINE` (About), `SEO` (titles/descriptions of key pages), `featured` (3 cases on the home page; cards there carry no case numbers on purpose).
- `content/articles/<key>.md`: full LinkedIn article texts (front matter `title`, `date`, `url`; body verbatim). If the file exists, the build writes `/insights/<key>/` and cards link there.
- `web/img/insights/<key>.webp` cover; `web/img/insights/<key>/NN.webp` in-article images; pixel sizes in `tools/img_sizes.json`.
- `content/production-note.md`: monthly note under the production chart (update `date`/`data_to`). `web/data/production.json` is refreshed by a GitHub workflow; do not hand-edit it.
- Hand-maintained: `web/_headers` (security headers, noindex for `/models/*` and `*.pages.dev`), `web/style.css`, `web/contact.js`, `web/functions/api/*.js`, `web/models/*` (interactive models), `web/docs/` (UK ENIC PDF).
- `web/models/oilfield-shift/`: 3D maintenance demonstrator (EN/RU), an exported copy (see README); its page text is the `demo=True` entry in `MODELS`.
- `tools/make_og.py` regenerates `web/og.png` (social card with headline and metrics) and `web/favicon.svg`; rerun when the headline or headline metrics change.
- Generated, commit them: `web/sitemap.xml`, `web/robots.txt`, `tools/lastmod.json` (sitemap dates change only when a page's HTML changes).
- Keep `web/google5ee18c8586b05b2f.html` (Search Console verification) and `web/d64e44d74df91f311902d640a0627c67.txt` (IndexNow key).

- ChatGPT backup route (Dec 2026): `docs/GPT_GUIDE.md`. The owner pastes a ChatGPT request into an issue titled `CHATGPT_WRITE ...`; `.github/workflows/chatgpt-writer.yml` runs `tools/gpt_apply.py` (FILE/EDIT/DELETE/IMAGE anywhere except `.git/` and `.github/`), `tools/convert_images.py`, rebuilds and commits to main. `site-build.yml` rebuilds after manual edits on github.com. New articles can be a single md file: front matter `title`, `date`, `tag`, `summary` (+ optional `seo_title`, `seo_description`, `url`) registers them without touching `ARTICLES`/`ORDER`. Before working, pull main: commits from these workflows may be there.
- ChatGPT session bootstrap and memory synchronisation: docs/GPT_GUIDE.md is the mandatory entry point for every new ChatGPT site chat. ChatGPT must read the current main versions of this skill, README.md and docs/GPT_GUIDE.md before site work, then read the relevant source files. This skill remains the single authoritative project memory; do not create duplicate memory/state/decision files. After any material project change (verified fact, accepted decision, content rule, architecture, workflow, file responsibility, deployment behaviour or known limitation), update the relevant existing section of this skill in the same CHATGPT_WRITE request as the implementation. Update README.md only for technical-map/build/deploy changes and GPT_GUIDE.md only for ChatGPT-process changes. Keep Claude's branch/PR/owner-approval workflow unchanged; ChatGPT continues to use the separate issue-based route. Record confirmed facts separately from proposals and open questions. Routine chat activity does not belong in project memory.

## Facts policy

1. Use only facts the owner gave: his messages, his CVs and interview notes, existing site text. Do not invent numbers, clients, dates, roles or outcomes. If a source marks something as reconstructed or to be verified (for example the three-pipe gathering and VSM water injection stories), leave it out until he confirms.
2. Employer labels: Salym Petroleum Development is "Shell JV" only up to March 2023, when Shell exited; 2023–2024 work is "Salym Petroleum". Experience is operator side plus the Rosneft engineering centre (contractor side); no "PMC" wording.
3. Experience: never state the number of years (owner rule, Nov 2026); say "a long career in upstream oil & gas". Rosneft 2008–2011 was the in-house engineering centre delivering studies for Rosneft subsidiaries (contractor side). Do not call the whole period "operator side": 2024–now is independent advisory. Availability: "available immediately".
4. Education: Specialist Diploma (5-year), Kuban State Technological University, 2007; UK ENIC: comparable to UK Bachelor (Honours), RQF Level 6. Not "Master's".
5. No unverifiable claims ("adopted as best practice", named NOC clients, management adoption) unless he confirms them. Anonymised studies keep "illustrative figures, relative values only", with no asset names or absolute costs.
6. When in doubt, ask one short question instead of guessing. Case 10 (well-pad siting) is SPD, 2018–2023. Case 06 (network models): he did not create the original GAP models; he developed them into the complete field-wide model (500+ km, per Galkin) by validating and extending them, and was flow assurance TA2 at SPD. Do not write "built from scratch".

## Workflows

**New LinkedIn article.** Needs the URL, the full text and the cover. Cloud sessions cannot open LinkedIn, so either the owner pastes text, link and cover, or the work runs in a local Claude Desktop session with Claude in Chrome. Then: save `content/articles/<key>.md` (verbatim, keep links), save the cover as `web/img/insights/<key>.webp` (about 800x449), add the entry to `ARTICLES` (copy the shape of an existing one: `t`, `tag`, `d` like "26 Oct 2026", `w` word count, `u`, summary), put the key first in `ORDER`, add `ART_SEO[key]` (title up to 65 characters including " | Evgeny Maradin", description up to 160), and add sizes for any in-article images.

**Search checklist for every article** (Search Console, Nov 2026: most impressions come from UAE searches for ADNOC tenders; titles that name the topic get shown, vague ones do not):
1. Pick the phrase a contractor or operator would type (company + project + year, e.g. "ADNOC 2027 tenders", "Chevron West Qurna 2"). `ART_SEO` title starts with it (<= 65 with " | Evgeny Maradin"); the description (<= 160) gives 2-3 concrete facts from the article and what the reader gets.
2. Start the body with an "At a glance" box: a block from `:::glance` to `:::`, 3-5 lines `- **Label:** fact`, facts taken only from the article text.
3. Optional front matter `keywords:` (comma-separated) goes into the Article JSON-LD.
4. Tags in `ARTICLES[key]["tag"]` drive "Related reading" (same country/topic first, then region group: Gulf, Iraq, CIS, Framework), so use the existing country names.
5. The cover gets the article title as alt text and goes into the image sitemap automatically.

**Monthly production update** (owner's standing request, Nov 2026: do it every month, in the site chat):
1. The GitHub workflow `production-data.yml` refreshes `web/data/production.json` on the 12th (after the EIA STEO release) and the 24th. Check its latest commit landed; if not, run `tools/update_production.py` or trigger the workflow.
2. Check the estimate split in the JSON: `est_from` and each country's `e` index = first month that is a STEO estimate (after the country's last EIA-reported month). Never call an estimated month "reported". The page labels use `est_from` (`web/production.js`: total line "includes EIA estimates", auto line "(estimate)", chart marker "estimates").
3. Rewrite `content/production-note.md`: `date` = today, `data_to` = last month in the data with the estimate range, e.g. "October 2026 (August to October are EIA estimates)". Body: Middle East total (Feb 2026 pre-crisis, May low, latest), each Gulf producer as % of February at the low and now, what changed since last month, one FEL takeaway. Numbers only from production.json; say which months are estimates.
4. Build twice, check /insights/ at 1366 and 390 px, PR, merge, report in Russian with the new numbers.

**New or edited case.** Edit the dict in `CASES` (slug, n, label, years, title, teaser, metric, metric_l, big, tags, meta with 4 pairs, context, role, challenge, action list, result, insight key for related reading). A new case gets the next `n` and goes at the end; the case count text comes from `NUM[len(CASES)]` (add a word to `NUM` if needed). Optional chart: inline SVG in `FIGURES[slug]` using the `.case-fig` classes; check its labels at 390 px.

**Headline, metrics or title change.** Update the page text and `SEO`, then rerun `make_og.py`. The build asserts search titles <= 65 and descriptions <= 160 characters; long case titles/teasers get an entry in `CASE_SEO`.

## LinkedIn link preview (lesson from the Malampaya article, Dec 2026)
What went wrong: LinkedIn scraped the new article while a second deploy was running; the cover JPEG (`/img/og/<key>.jpg`) returned HTTP 500 for those minutes, so LinkedIn fell back to the first figure and cached it by image URL. Re-inspecting did not help until the URL changed. Its Post Inspector also showed "No author found" and guessed the publish date from a date in the text.
Fixed in the build: `og:image` URLs carry `?v=<content hash>`; every page has `<meta name="author">`; articles have `article:published_time` and `article:author`.
Rules when publishing an article that will be shared on LinkedIn:
1. Do not hand over the teaser or link, and do not merge another PR, until the article deploy is live: check with curl that the page shows the new `og:image ...?v=` tag and that this image URL returns 200 `image/jpeg`.
2. Batch fixes for a fresh article into one PR; avoid back-to-back deploys in the hour the owner is posting.
3. Tell the owner to run linkedin.com/post-inspector on the URL before posting; if the preview is wrong anyway, change the image so its `?v=` changes, or post with the square cover attached and the preview card removed.

## Build, test, hand over

1. Run `python3 tools/build_site.py web` twice; the second run must change nothing. On Windows, write files with LF line endings (CRLF churns every page and every sitemap date).
2. `pip install playwright` if needed, then `python3 .claude/skills/maradin-site/scripts/qa.py web <tmp_dir>`. Expected and harmless: `label.hp` (anti-spam honeypot) and `404 /api/prices` on /insights/ (a Cloudflare Pages Function for the price ticker, not served by the local test server). Look at screenshots of changed pages at both widths, and at 360 px for anything wide (models, charts, tables).
3. Work on a branch `claude/<topic>`, commit with a clear message and open a PR to `main`. Cloudflare Pages deploys `main` within 1–2 minutes of a merge and posts a preview check on the PR. Merge only when the owner asks for it in the current conversation.
4. Report in Russian: what changed (a small table is fine), the PR link, and what to check on the phone. Say what you could not verify yourself (the live site and LinkedIn are not reachable from cloud sessions).

## Known limits

- The site lives on `evgenymaradin.com` (registered at Cloudflare, November 2026; renews yearly). `web/functions/_middleware.js` 301-redirects `www.evgenymaradin.com` to it. The old `evgeny-maradin.pages.dev` still serves the site (owner wants it reachable for now; canonical tags point to the new domain); to retire it, add it to `REDIRECT_FROM`. LinkedIn Post Inspector could not fetch `*.pages.dev`, which was the reason for the domain.
- Cloud sessions cannot reach LinkedIn, the live site or the owner's browser. Workaround: give the owner a prompt for a local Claude Desktop session with Claude in Chrome that copies the LinkedIn content verbatim into a Google Doc, then read the doc via Google Drive (this is how `RECS` was filled).
- Email: `hello@evgenymaradin.com` is the public address (`EMAIL` in the build). Cloudflare Email Routing forwards it to Gmail; the owner replies from it via Gmail "Send mail as" (Resend SMTP). The contact form sends through Resend from `hello@` (domain verified, DNS records `resend._domainkey`, `send`, `rsend`, `_dmarc`), mails the owner a Google Calendar "invite" button for call requests and the visitor a confirmation.
- Contact form spam filter: `SPAM_EMAILS` / `SPAM_PATTERNS` in `web/functions/api/contact.js` silently drop cold SEO/web-agency pitches (the form still shows success). Add new spammer addresses there; test real enquiries still pass.
- `style.css` and `contact.js` are linked with a content hash (`?v=`); phones otherwise keep stale CSS and render new HTML unstyled.
- Recommendations: `RECS` in the build (verbatim LinkedIn texts; `x` = home excerpt, `t` = full text on About). Never edit or invent quotes.
- Owner's rule: do not add "Your experience" / engagement-question blocks to articles unless he asks.
- Google Search Console is verified with the HTML file. The sitemap and IndexNow submissions are automatic; "Request indexing" is the owner's button and has a daily quota.
- Fonts: Inter is loaded from Google Fonts in every page head. Ask before restyling. Design option B ("Engineering": IBM Plex, blue accent) was proposed but not chosen yet.
