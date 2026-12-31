"""Generates the static multi-page site into web/ (run once; output is committed)."""
import os, sys, html, json

OUT = sys.argv[1]
LI = "https://www.linkedin.com/in/evgeny-maradin-5279b85a/"
# Training on About (from the owner's certificates; Six Sigma White Belt left out on purpose)
TRAINING = [
    ('<a href="https://coursera.org/verify/0CD184PEGIOH" target="_blank" rel="noopener">AI &amp; ML Applications in the Oil and Gas Industry ↗</a>', "L&amp;T EduTech via Coursera", "2025"),
    ("HAZID and HAZOP: structured hazard analysis (16 h)", "Yamnuska, member of the Canadian Safety Institute", "2023"),
    ("Integrated Production System Modelling, GAP-RESOLVE (40 h)", "Shell / Salym Petroleum, IRM-IPSM programme", "2017"),
    ("Project Management Framework", "Shell", "2017"),
    ("Project Management School, course M021: planning and controlling projects", "PM University (PMSOFT), PMI R.E.P., 24 PDU", "2015"),
    ("Surface Development and NTR Mitigation for Unconventionals", "Shell Learning, Rijswijk", "2014"),
]
# Roles shown on the home hero: held (see TIMELINE) or targeted by the owner; no new claims.
ROLES = ["Lead Project Engineer", "Study Lead", "Concept Engineer", "Senior Project Engineer", "Concept Development Manager", "Pre-FEED / FEL Advisor"]
import hashlib
# cache-busting: phones keep old CSS/JS otherwise and render new HTML unstyled
def _v(path):
    try: return hashlib.md5(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", path), "rb").read()).hexdigest()[:8]
    except OSError: return "1"
CSS_V, JS_V, LB_V, PJ_V = _v("style.css"), _v("contact.js"), _v("lightbox.js"), _v("production.js")

# LinkedIn recommendations, verbatim (collected from the owner's profile, Nov 2026).
# "x" = excerpt for the home page (verbatim, cut with an ellipsis); "t" = full text for About.
REC_ALL = LI + "details/recommendations/"
RECS = [
    dict(n="Runo Mijnarends", h="Energy industry expert · ex-McKinsey · ex-Shell", r="Worked with Evgeny on the same team",
         u="https://www.linkedin.com/in/runo-mijnarends/",
         x="I found Evgeny to be an excellent engineer, integrator and team mate. … I would highly recommend working with him.",
         t="When we worked together on an onshore oil project in 2017-18, I found Evgeny to be an excellent engineer, integrator and team mate. His combination of strong conceptual thinking, pragmatism, results orientation, project management ability, communication skills and sense of humour made him a highly effective and appreciated member of the team. I expect him to thrive in environments where cross-disciplinary integration, cross-cultural communication and stakeholder management are key. I would highly recommend working with him."),
    dict(n="Alexander Galkin", h="Engineering Project Manager · Asset Integrity Manager · Shell", r="Managed Evgeny directly",
         u="https://www.linkedin.com/in/alexander-galkin-38ba9742/",
         x="Evgeny has strong, hands-on experience in integrated Pre-FEED development … has successfully developed a complete field-wide pipeline network model exceeding 500 km. This model proved critical for evaluating alternative development scenarios …",
         t="Evgeny has strong, hands-on experience in integrated Pre-FEED development, consistently delivering high-quality trade-off studies and competitively selected design options for production well-pad configurations, oil-gathering pipeline systems, and associated infrastructure facilities. He is highly proficient in PIPESIM, Petex GAP, and HYSYS, and has successfully developed a complete field-wide pipeline network model exceeding 500 km. This model proved critical for evaluating alternative development scenarios and significantly contributed to the company’s field development plan update."),
    dict(n="Nico E. van der Veen", h="Project Control Director · Major Capital Projects", r="Worked with Evgeny on different teams",
         u="https://www.linkedin.com/in/nico-e-van-der-veen/",
         x="Evgeny is a very dedicated and experienced concept engineer and able to explain different concepts and the rationale why to go for a certain solution. I would hire Evgeny without any hesitation on my project.",
         t="Evgeny is a very dedicated and experienced concept engineer and able to explain different concepts and the rationale why to go for a certain solution. I would hire Evgeny without any hesitation on my project."),
    dict(n="Irshat Musin", h="Lead Process Engineer · Salym Petroleum Development", r="Worked with Evgeny on different teams",
         u="https://www.linkedin.com/in/irshat-musin-a19078195/",
         t="I was glad to working with Evgeny at Salym Petroleum Development on the APG usage strategy development and the long-term Field Development Plan. Evgeny demonstrated outstanding capability in concept development, project and process engineering, as well as flow assurance. His leadership in feasibility studies and risk management ensured that complex engineering tasks were transformed into practical, value-adding solutions. By guiding pre-FEED contractors and aligning technology screening with business objectives, he delivered clear strategies for unconventional reserves and gas utilization. What impressed me most was Evgeny’s ability to lead cross-functional teams with effective communication and sharp analytical thinking. In the Field Development Plan, he coordinated reservoir development with facilities and infrastructure upgrades, balancing production growth with CAPEX efficiency. Evgeny combines technical excellence with a rare ability to listen and build consensus, making him an invaluable professional for complex upstream projects."),
    dict(n="Ruslan Kaibyshev", h="Oil &amp; Gas Executive · Upstream Technology, Commercial Strategy · MBA", r="Managed Evgeny directly",
         u="https://www.linkedin.com/in/ruslan-kaibyshev/",
         t="I worked with Evgeny Maradin at Rosneft, where he was part of my team, and later we collaborated at Gazprom Neft. Evgeny is a highly competent engineer with strong expertise in concept development and project engineering. He combines deep technical knowledge with strategic vision and delivers results even in the most complex projects. Reliable, responsible, and professional – Evgeny is a valuable colleague and a trusted team player."),
    dict(n="Mervin Frumau", h="Geoscientist · Exploration, Development, Well and Reservoir Management", r="Worked with Evgeny on different teams",
         u="https://www.linkedin.com/in/mervin-frumau-68745a/",
         t="Having worked with Evgeny at Shell's joint venture with GPN I am pleased to provide recommendation. He was my go-to contact for concept engineering when we had to evaluate a set of growth opportunities across multiple geological plays with varying fluids, and he was also integral part of the companies large south hub extension project. His professionalism transpired through his dedication and ability to quickly provide pragmatic solutions whereby he shared his knowledge with others. He is an aimable personality that contributes to team spirit. I am confident that he will be successful in any organisation."),
]


def rec_card(r, full=False):
    q = html.escape(r["t"] if full else r["x"], quote=False)
    return (f'<figure class="rec"><blockquote>“{q}”</blockquote><figcaption>'
            f'<a href="{r["u"]}" target="_blank" rel="noopener">{r["n"]} ↗</a><span>{r["h"]}</span><span>{r["r"]}</span></figcaption></figure>')

PULSE = "https://www.linkedin.com/pulse/"
EMAIL = "hello@evgenymaradin.com"
UPDATED = "November 2026"
SITE = "https://evgenymaradin.com"
PAGES = []  # paths written by page(), for sitemap.xml
# search titles (<= ~65 chars) and descriptions (<= ~160 chars) for the key pages
SEO = {
    "": ("Evgeny Maradin | Lead Project Engineer, Pre-FEED / FEL",
         "Lead Project Engineer for Pre-FEED / FEL in upstream oil & gas: brownfield, concept select, CAPEX savings. Open to permanent, contract and rotational roles."),
    "about": ("About Evgeny Maradin | Lead Project Engineer – Pre-FEED / FEL",
              "A long upstream oil & gas career on both sides: mostly operator (Shell JV, Gazprom Neft), plus a Rosneft engineering centre. FEL1–FEL2, Pre-FEED, brownfield."),
    "advisory": ("FEL & Pre-FEED Advisory for Upstream Oil & Gas | Evgeny Maradin",
                 "Independent FEL and Pre-FEED reviews, concept select, brownfield constraint analysis and EPC bid support for operators, contractors and investors."),
    "cases": ("Case Studies: Concept Select, Brownfield, CAPEX | Evgeny Maradin",
              "Nine upstream cases: portfolio integration (-57% CAPEX), water injection re-engineering, gas debottlenecking Pre-FEED, well-pad siting, EPC bid analysis."),
    "insights": ("Upstream FEL Insights & Interactive Models | Evgeny Maradin",
                 "Frameworks, interactive models and regional analysis on FEL, Pre-FEED and brownfield development in Iraq, Kuwait, Oman, UAE and Kazakhstan."),
    "contact": ("Contact Evgeny Maradin | Projects, Expert Calls, Hiring",
                "Send a message or book a free 30-minute intro call about a role, a study or an expert call. Based in the Philippines, available immediately."),
}
PERSON = ('{"@context":"https://schema.org","@type":"Person","name":"Evgeny Maradin","url":"%s/",'
          '"jobTitle":"Lead Project Engineer – Pre-FEED / FEL","email":"mailto:%s",'
          '"image":"%s/img/evgeny-maradin.webp","sameAs":["%s"],"homeLocation":{"@type":"Place","name":"Philippines"},'
          '"knowsAbout":["FEL1–FEL2","Pre-FEED","Concept Selection","Brownfield Development","CAPEX Optimisation","Upstream Oil and Gas"]}'
          % (SITE, EMAIL, SITE, LI))

NAV = [("/cases/", "Cases", ""), ("/advisory/", "Advisory", ""), ("/insights/", "Insights", ""),
       ("/about/", "About", "hide-sm"), ("/contact/", "Contact", "hide-sm")]


HUBS = {"cases": "Cases", "insights": "Insights", "advisory": "Advisory", "about": "About", "contact": "Contact"}


def structured_data(path, title, url, ld_json=None):
    """One JSON-LD block per page: Person + WebSite on home, ProfilePage on About,
    BreadcrumbList everywhere else, plus any page-specific item (articles)."""
    person = json.loads(PERSON); person.pop("@context"); person["@id"] = f"{SITE}/#person"
    graph = []
    if path == "":
        graph += [person, {"@type": "WebSite", "@id": f"{SITE}/#website", "url": f"{SITE}/", "name": "Evgeny Maradin",
                           "inLanguage": "en", "publisher": {"@id": f"{SITE}/#person"}}]
    else:
        parts = path.split("/")
        crumbs = [("Home", f"{SITE}/"), (HUBS.get(parts[0], html.unescape(title)), f"{SITE}/{parts[0]}/")]
        if len(parts) > 1:
            crumbs.append((html.unescape(title), url))
        graph.append({"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)]})
        if path == "about":
            graph.append({"@type": "ProfilePage", "url": url, "mainEntity": person})
    if ld_json:
        item = json.loads(ld_json); item.pop("@context", None); graph.append(item)
    data = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">{data}</script>'


def og_image_jpg(img_url):
    """Social networks (LinkedIn above all) handle WebP previews poorly: publish a 1200 px JPEG copy."""
    img_url = img_url.split("?")[0] if img_url else img_url
    if not img_url or not img_url.endswith(".webp") or not img_url.startswith(SITE):
        return None
    src = os.path.join(OUT, img_url[len(SITE) + 1:])
    name = os.path.splitext(os.path.basename(src))[0] + ".jpg"
    dst = os.path.join(OUT, "img", "og", name)
    try:
        from PIL import Image
    except ImportError:
        return None
    im = Image.open(src).convert("RGB")
    w, h = 1200, round(im.height * 1200 / im.width)
    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.resize((w, h), Image.LANCZOS).save(dst, "JPEG", quality=85, optimize=True, progressive=True)
    # version the URL by content: LinkedIn caches a preview image by URL, so a changed
    # (or once failed) image needs a new URL to be fetched again
    import hashlib
    v = hashlib.md5(open(dst, "rb").read()).hexdigest()[:8]
    return f"/img/og/{name}?v={v}", w, h


def page(path, title, desc, body, active="", seo=None, og=None, ld_json=None, published=None):
    nav = "".join(
        f'<a href="{h}"{" class=%s" % c if c else ""}{" aria-current=page" if h == active else ""}>{t}</a>'
        for h, t, c in NAV)
    full_title = "Evgeny Maradin | Concept Development / FEL" if path == "" else f"{title} | Evgeny Maradin"
    if path in SEO:
        full_title, desc = SEO[path]
    if seo:
        full_title, desc = seo[0] or full_title, seo[1] or desc
    url = f"{SITE}/{path}/" if path else f"{SITE}/"
    assert len(full_title) <= 65 and len(desc) <= 160, ("SEO length", path, len(full_title), len(desc))
    ld = structured_data(path, title, url, ld_json)
    og_type, og_img = ("article", og) if og else ("website", None)
    og_jpg = og_image_jpg(og_img) if og_img else None
    og_img_tags = (f'<meta property="og:image" content="{SITE}{og_jpg[0]}"><meta property="og:image:secure_url" content="{SITE}{og_jpg[0]}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="{og_jpg[1]}"><meta property="og:image:height" content="{og_jpg[2]}">' if og_jpg else
                   f'<meta property="og:image" content="{og_img}">' if og_img else
                   f'<meta property="og:image" content="{SITE}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')
    og_img_tags += f'<meta property="og:image:alt" content="{html.escape(full_title)}"><meta property="og:site_name" content="Evgeny Maradin"><meta property="og:locale" content="en_US">'
    # author and publish date for link previews (LinkedIn otherwise guesses a date from the text)
    og_img_tags += '<meta name="author" content="Evgeny Maradin">'
    if published:
        og_img_tags += (f'<meta property="article:published_time" content="{published}T08:00:00+08:00">'
                        f'<meta property="article:author" content="{SITE}/about/">')
    PAGES.append(url)
    # market ticker only on the Insights page (next to the production data), not site-wide
    ticker = ('<div class="ticker" id="ticker" aria-label="Oil and gas benchmark prices"><div class="container ticker-row"><b>Markets</b>'
              '<span class="ticker-items" id="ticker-items"></span><small id="ticker-time"></small></div></div>\n') if path == "insights" else ""
    ticker_js = '<script src="/ticker.js" defer></script>\n' if path == "insights" else ""
    doc = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(full_title)}</title><meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:title" content="{html.escape(full_title)}"><meta property="og:description" content="{html.escape(desc)}"><meta property="og:type" content="{og_type}">
<meta property="og:url" content="{url}">{og_img_tags}
<meta name="twitter:card" content="summary_large_image">{ld}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap"><link rel="stylesheet" href="/style.css?v={CSS_V}"></head><body>
{ticker}<header><div class="container nav"><a class="brand" href="/" aria-label="Evgeny Maradin, home"><i class="bn-full">Evgeny Maradin</i><i class="bn-short">EM</i><span>.</span></a><nav>{nav}</nav></div></header>
<main id="top">{body}</main>
<section id="contact" class="contact"><div class="container contact-grid"><div><p class="eyebrow">Contact</p><h2>For roles, studies and expert calls.</h2></div><div><a href="mailto:{EMAIL}">{EMAIL}</a><button class="copy" type="button" data-copy="{EMAIL}">Copy email</button><a href="tel:+639669813383">+63 966 981 3383</a><a class="wa" href="https://wa.me/639669813383" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg> WhatsApp ↗</a><a href="/contact/?type=call">Book a free 30-min call →</a><a href="{LI}" target="_blank" rel="noopener">LinkedIn ↗</a><p class="avail"><a href="/docs/evgeny-maradin-cv.pdf" target="_blank" rel="noopener">Download CV (PDF)</a>Project enquiries by email. Based in the Philippines, available immediately.</p></div></div></section>
<footer><div class="container"><span>Evgeny Maradin · <a href="/cases/">Cases</a> · <a href="/advisory/">Advisory</a> · <a href="/insights/">Insights</a> · <a href="/about/">About</a> · <a href="/contact/">Contact</a></span><span>Concept Development / FEL | Upstream Oil &amp; Gas · Updated {UPDATED}</span></div></footer>
<script>document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{{const t=b.dataset.copy;try{{await navigator.clipboard.writeText(t)}}catch(e){{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove()}}b.textContent='Copied: '+t;setTimeout(()=>b.textContent='Copy email',2500)}}))</script>
{ticker_js}<script src="/lightbox.js?v={LB_V}" defer></script></body></html>'''
    d = os.path.join(OUT, path)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(doc)


# search titles/descriptions for case pages whose title or teaser is too long for Google (title <= 65 incl. suffix, description <= 160)
CASE_SEO = {
    "network-models": ("Field Network Models: Gathering & Injection | Evgeny Maradin", "Field-wide Petex GAP model of gathering and water injection, 500+ km, about 100 pads, 1,500+ wells: the hydraulic basis for five studies, 2017-2024."),
    "bazhenov-appraisal": ("Bazhenov Appraisal: Early Production Facility | Evgeny Maradin", None),
    "yaro-yakhinskoye": ("Yaro-Yakhinskoye: Arctic Oil-Rim Development | Evgeny Maradin", "Shareholder-side facilities lead for a 1.2 Mtpa Arctic oil-rim development, from concept and Pre-FEED through FEED to FID and construction start."),
    "minor-capex": ("Minor CAPEX: Debottlenecking & Integrity | Evgeny Maradin", None),
    "apg-pre-feed": ("APG Utilisation Pre-FEED: Associated Gas Case | Evgeny Maradin", "Owner-side Pre-FEED on associated gas: found the facility was gas-limited, selected a right-sized debottlenecking fix and screened about 19 gas-use routes."),
    "water-injection": ("Water Injection Re-engineering: 80% Lower CAPEX | Evgeny Maradin", "Merged a development scope and an integrity programme into one study and replaced an oversized redevelopment concept: VRR 70% to 95% at 80% lower CAPEX."),
    "portfolio-integration": ("Portfolio Integration Case: ~57% CAPEX Cut | Evgeny Maradin", None),
    "south-hub": ("South Hub: Brownfield Expansion Concept | Evgeny Maradin", None),
    "well-pad-siting": ("Well-Pad Siting Method: 10–50% Lower Cost | Evgeny Maradin", None),
}

NUM = {7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", 11: "Eleven", 12: "Twelve"}

# ---------------- CASES ----------------
CASES = [
    dict(slug="portfolio-integration", n="01", label="Shell JV · Western Siberia", years="2017–2023",
         title="Portfolio Integration – 6 Fields", feature=True,
         teaser="Restructured development across six mature assets and identified shared infrastructure that changed the portfolio investment case.",
         metric="~57%", metric_l="CAPEX reduction<br>≈ $48M", big="~57% portfolio CAPEX reduction (≈ $48M). Investment recommendation approved at shareholder level.",
         tags=["FEL1–FEL2", "Integration", "CAPEX"],
         meta=[("Client", "Salym Petroleum Development (Shell JV)"), ("Period", "2017–2023"), ("Role", "Concept development lead"), ("Phase", "FEL1 – Pre-FEED")],
         context="Multiple mature assets with fragmented, duplicated infrastructure and high combined CAPEX.",
         role="Led concept development and the cross-field integration study (FEL1 – Pre-FEED).",
         challenge="Each asset was planned independently, with no visibility of cross-field synergies. Individual CAPEX estimates were commercially unviable as a portfolio.",
         action=["Restructured the development approach across six fields.", "Identified infrastructure sharing opportunities between assets.", "Prepared the integrated investment case for the JV shareholders."],
         result="~57% CAPEX reduction (≈ $48M). The investment recommendation was approved at shareholder level.",
         insight="portfolio-risk"),
    dict(slug="water-injection", n="02", label="Salym Petroleum · Asset Integrity", years="2023–2024",
         title="Water Injection Re-engineering",
         teaser='Merged a development scope and an asset-integrity programme into one study and replaced a disproportionate redevelopment concept: VRR from 70% to 95% at 80% lower CAPEX.',
         metric="80%", metric_l="CAPEX reduction<br>$3.6M saved", big='80% CAPEX reduction ($3.6M saved), Profitability Index up 300% and voidage replacement from 70% to 95%. Approved at Decision Review Board.',
         tags=["Brownfield", "DRB", "Economics"],
         meta=[('Client', 'Salym Petroleum Development'), ('Period', '2023–2024'), ('Role', 'Concept Development Manager'), ('Gate', 'Decision Review Board')],
         context='A mature oil field with a voidage replacement ratio (VRR) of about 70%, a direct threat to reservoir pressure and recovery. The water injection system had been designed for low rates and could no longer deliver the required pressure or capacity. Separately, an asset-integrity scope for the same area was already heading to the DRB with its own budget.',
         role='Concept lead: overall management, concept definition and flow assurance, leading five discipline leads from development, production engineering, integrity, operations and finance.',
         challenge='Six months to reach VRR close to 1 by cluster with a Profitability Index above 1 while cutting base CAPEX. The original redevelopment concept was technically valid but commercially disproportionate for the remaining asset life.',
         action=['Merged the development scope and the asset-integrity programme into one study to capture the synergy.', 'Ran root-cause and flow-assurance analysis and set the key indicators.', 'Designed reconfiguration scenarios, from a partial upgrade to local flow rerouting.', 'Applied competitive scoping to balance risk, cost and performance, re-using existing infrastructure wherever possible.', 'Built the economic model and defended the business case at the Decision Review Board.'],
         result='Endorsed as the base development scenario: debottleneck the well pad nearest the main high-pressure injection corridor and move producers and injectors to remote pads supported by produced water. 80% CAPEX reduction ($3.6M), Profitability Index +300%, VRR from 70% to 95%, asset life extended.',
         insight="shopping-cart"),
    dict(slug="apg-pre-feed", n="03", label="Salym Petroleum · Associated gas", years="2023–2024",
         title="APG Utilisation Pre-FEED",
         teaser='Owner-side Pre-FEED on associated gas: found the facility was gas-limited, selected a right-sized debottlenecking fix and screened about 19 gas-use routes with my own scoring method.',
         metric="$160M", metric_l="project scale<br>Pre-FEED", big='Gas loading peaking at 2.15× installed capacity; a compact pre-separation takeoff about 3× cheaper than separator options and the only one stable at peak gas-oil ratio. Pre-FEED for a $160M project.',
         tags=["Study Management", "Pre-FEED", "Gas"],
         meta=[("Client", "Salym Petroleum Development"), ("Period", "2023–2024"), ("Role", "Study lead"), ("Duration", "8 months")],
         context='Associated petroleum gas utilisation at a mature onshore oil asset. As the field gassed out, the gas-oil ratio was set to rise roughly 13-fold over field life, and the existing processing facility was already close to capacity.',
         role='Study lead on the owner side as Concept Development Manager. Engineering was executed by an external technical centre under my direction; the evaluation criteria, the weighted scoring method and the one-page decision-brief format were my design.',
         challenge='Find the true capacity constraint over the full life of field, fix it without building permanent worst-case steel, and decide what to do with the gas, all within an eight-month Pre-FEED that had to align production, facilities and contractor scopes.',
         action=['Screened facility loading phase by phase (liquid, oil, water, gas) with a hydraulic throughput model over a 17-year profile: the asset was gas-limited, not liquid-limited.', 'Checked equipment adequacy unit by unit: actual against rated flow on every separator, scrubber, flare and multiphase pump.', 'Identified the system bottlenecks together with the process engineer and set the engineering direction; proposed most of the practical options, with the contractor adding the unconventional ones.', 'Defined three debottlenecking configurations to comparable maturity and screened them on cost and on stability at peak inlet gas-oil ratio.', 'Defined the weighted scoring method, trained the engineering centre to apply it and required a one-page technical note per option, so weak options were dropped before deep engineering.', 'Screened about 19 gas-use routes, from third-party processing, reinjection and power to GTL, methanol and LNG, down to a realistic shortlist.', 'Flagged early that the inlet tie-in needed a facility shutdown, so the work was folded into a planned turnaround.'],
         result='Compact pre-separation gas takeoff selected: about 3× cheaper than the separator-based options and the only configuration stable at peak gas-oil ratio. The gas peak lasts about five years, so capacity was phased instead of sized for permanent worst case, and the short plateau ruled out gas chemistry as the wrong scale of solution. Pre-FEED delivered for the $160M project as the basis for concept selection and investment readiness.',
         insight="pressure"),
    dict(slug="yaro-yakhinskoye", n="04", label="Gazprom Neft · Arctic onshore", years="2014–2017",
         title="Yaro-Yakhinskoye Field Development",
         teaser="Shareholder-side facilities lead for a 1.2 Mtpa oil-rim development tied into a live gas-condensate field, from concept and Pre-FEED through FEED and detailed design to FID and construction start.",
         metric="1.2 Mtpa", metric_l="oil-rim development<br>first oil Dec 2018", big="Two design institutes, two shareholders and the JV operator aligned from concept to FID; a FEED interface gap closed in a week, so state expert review and the construction permit stayed on schedule. First oil December 2018.",
         tags=["FEED", "Brownfield", "Execution"],
         meta=[("Client", "Gazprom Neft (shareholder) · Arcticgas JV"), ("Period", "2014–2017"), ("Role", "Shareholder-side PMO, facilities lead"), ("Phase", "Concept → FID and construction start")],
         context="Oil rims of the Yaro-Yakhinskoye field, developed by the Arcticgas JV (Gazprom Neft and Novatek, 50:50) and tied into a gas-condensate field that had been producing since 2015. Arctic onshore: permafrost, a remote site and civil works possible only in winter.",
         role="Facilities lead in Gazprom Neft's project office for the Yamal region (GPN-Razvitie), on the shareholder side. The design contracts sat with the JV operator; technical direction of the facilities scope sat largely with the project office.",
         challenge="New facilities had to be tied into live production in a remote Arctic environment. Civil works were possible only in winter, so a month's slip in design approval risked a one-year deferral, and survey data and key tie-in areas were split between two design institutes.",
         action=["Set tasks for and reviewed the corporate research centre through concept and Pre-FEED; initiated several of the development options and presented them at company and JV decision boards.",
                 "Oversaw FEED and detailed design by two design institutes: field facilities and the central oil treatment unit, and the pump station with the 57 km export pipeline.",
                 "Ran design reviews and approvals with the experts of both shareholders and the operator, and drove comments to closure.",
                 "On my own initiative ran an integrated review of key FEED documents and found a mismatch at the export pipeline / central processing facility tie-in; brought the institutes and stakeholders together, and the correction was aligned within a week.",
                 "Oversaw early-works packages to accelerate equipment delivery and protect the first-oil date; took part in the FID defence.",
                 "Organised HAZOP sessions as secretary to the chairman and closed out the actions with the institutes."],
         result="State expert review passed on time with no interface findings, and the construction permit was secured on schedule. I left after FID and construction start; first oil was achieved in December 2018 (1.2 Mtpa, 57 km export pipeline).",
         insight="integrated-fd"),
    dict(slug="network-models", n="05", label="Salym Petroleum · Production systems", years="2017–2024",
         title="Field-Wide Network Models Behind the Studies",
         teaser="Developed a complete field-wide Petex GAP network model of the oil gathering and water injection systems, more than 500 km of pipelines, around 100 pads and 1,500+ wells, and used it as the hydraulic basis for five of the studies on this site.",
         metric="1,500+", metric_l="wells in the<br>network models", big="More than 500 km of pipelines, around 100 pads and more than 1,500 wells in one field-wide network model that carried the hydraulics in five studies from 2017 to 2024.",
         tags=["Flow Assurance", "Petex GAP", "PIPESIM", "Network Modelling", "Water Injection", "Gathering"],
         meta=[("Client", "Salym Petroleum Development (Shell JV until 2023)"), ("Period", "2017–2024"), ("Role", "Flow assurance Technical Authority (TA2)"), ("Tool", "Petex GAP")],
         context="A mature multi-field asset with a large oil gathering network and a water injection system built as two independent high-pressure systems. Field-wide network models of both existed in Petex GAP, built pad by pad, around 100 pads, because well-by-well versions of more than 1,500 wells ran too slowly for study work.",
         role="Technical Authority for flow assurance at Salym Petroleum (TA level 2). Developed the network models into a complete field-wide model, validated it before each forward-looking study and used it as the hydraulic basis for concept and project work. I have also built and validated network models in PIPESIM elsewhere in my career.",
         challenge="A network model is only as good as its last check. Before a study looks years ahead, the model has to match the network as it runs today, or every option inherits the same error.",
         action=["Validated the gathering and water injection models before each forward-looking study.",
                 "Extended both models to the prospective development areas, adding the planned pads and pipelines, to make one complete field-wide network model of more than 500 km.",
                 "Used the pad-level models as the calculation basis for development, debottlenecking and infrastructure studies across the asset."],
         result="The models carried the hydraulics in five studies on this site: <a href=\"/cases/portfolio-integration/\">Portfolio Integration – 6 Fields</a>, <a href=\"/cases/water-injection/\">Water Injection Re-engineering</a>, <a href=\"/cases/south-hub/\">South Hub – Brownfield Expansion</a>, <a href=\"/cases/minor-capex/\">Minor CAPEX Portfolio</a>, <a href=\"/cases/well-pad-siting/\">Well-Pad &amp; Corridor Siting Method</a>. Alexander Galkin, who managed Evgeny directly, wrote that the field-wide pipeline network model \u201cproved critical for evaluating alternative development scenarios and significantly contributed to the company\u2019s field development plan update.\u201d",
         insight="pressure"),
    dict(slug="south-hub", n="06", label="Shell JV · Upper Salym field", years="2017–2018",
         title="South Hub – Brownfield Expansion",
         teaser="Synchronised subsurface and surface decisions so that new facilities could be brought online and integrated into a live producing asset.",
         metric="7", metric_l="technical authority disciplines<br>signed off the concept", big="Concept selection approved: existing plant and pump station expanded in place, new water injection station at the tie-in point, phased in two stages.",
         tags=["Brownfield", "Concept Select", "Subsurface–Surface"],
         meta=[("Client", "Salym Petroleum Development (Shell JV)"), ("Asset", "South Hub, Upper Salym field"), ("Role", "Senior Concept Engineer"), ("Phase", "Assess / Concept Select")],
         context="New South Hub wells were set to raise production at the Upper Salym field. The existing dehydration plant (its first stage still under construction), the multiphase pump station and the water injection system all had to absorb it, while the field kept producing.",
         role="Senior Concept Engineer and author of the concept selection report. My job was to keep subsurface and surface decisions synchronised: bringing new facilities online and integrating them into the operating asset.",
         challenge="Facility capacity depended on development scenarios that were still moving. Every option had to fit live gathering, treatment, water injection and power systems, with brownfield limits on location and tie-ins.",
         action=["Tested facility capacity against the likely South Hub development scenarios together with reservoir engineering.", "Screened expansion and new-build options for the dehydration plant, the multiphase pump station and a new well-pad water injection station: location, capacity and phasing.", "Integrated the external power supply strategy into the concept.", "Recommended moving the main technical solutions into a separate early design stage, so the project could progress faster with lower design risk."],
         result="Concept selection approved by the Petroleum Engineering Manager after review by reservoir engineering, design and seven technical authority disciplines. Expand the existing plant and pump station in place, build a new water injection station near the tie-in point, phase the work in two stages. The programme ($300M+) then went to FEED, with me responsible for the handover, and I took part in the FID.",
         insight="me-brownfields"),
    dict(slug="minor-capex", n="07", label="Salym Petroleum · Asset & Integrity", years="2012–2024",
         title="Minor CAPEX Portfolio – Debottlenecking & Integrity",
         teaser="Led FEL for minor CAPEX projects that kept a mature asset running: debottlenecking, integrity and reliability of the gathering system and field facilities.",
         metric="$1–20M", metric_l="TEC per project<br>FEL1–FEL2", big="A continuous stream of $1M–$20M projects taken through FEL: debottlenecking up to 10% value uplift, integrity cost savings up to 20%, Profitability Index up to +25%.",
         tags=["Minor CAPEX", "Debottlenecking", "Integrity & Reliability"],
         meta=[("Client", "Salym Petroleum Development"), ("Scope", "Gathering system & field facilities"), ("Role", "Concept lead / Front-End Development Manager"), ("Project size", "TEC $1M–$20M")],
         context="A mature producing asset where much of the value sits in many small projects rather than one large one: removing bottlenecks, restoring integrity and improving the reliability of pipelines, gathering networks and field facilities.",
         role="Led minor CAPEX projects through FEL (FEL1–FEL2), from problem framing to an approved concept, as concept lead and Front-End Development Manager.",
         challenge="Each project is small on its own, so the risk is either over-engineering it or approving it without testing alternatives. Every option also had to fit a live system without disrupting production.",
         action=["Framed each problem against production, integrity and operating data before defining scope.", "Screened alternatives, including doing less: re-routing, re-use of existing equipment, phased scope.", "Used flow assurance and network analysis (PIPESIM, PETEX GAP) to size debottlenecking options.", "Applied competitive scoping and cost engineering, then took each concept to approval."],
         result="Debottlenecking and plant optimisation with up to 10% value uplift, integrity cost savings of up to 20%, and fast-track quick wins that raised Profitability Index by up to 25%.",
         insight="shopping-cart"),
    dict(slug="bazhenov-appraisal", n="08", label="Shell JV · Unconventional", years="2012–2014",
         title="Bazhenov Shale Appraisal – Early Production Facility",
         teaser="Client-side lead for KBR (Granherne) on the early production facility for an HPHT shale appraisal, from concept and Pre-FEED to handover for FEED.",
         metric="$46M", metric_l="appraisal project<br>client-side lead for KBR", big="Concept and Pre-FEED packages for the EPF of a $46M Bazhenov HPHT shale appraisal, taken through Technical Authority and shareholder approval and handed over for FEED and detailed design.",
         tags=["Unconventional", "HPHT", "Contractor Interface"],
         meta=[("Client", "Salym Petroleum Development (Shell JV)"), ("Period", "2012–2014"), ("Role", "Conceptual Design Engineer, client-side lead"), ("Scope", "Early Production Facility")],
         context="Appraisal of the Bazhenov formation, a high-pressure, high-temperature shale in Western Siberia, at a Shell JV asset. Appraisal wells needed an early production facility to handle test production while the resource was still being understood.",
         role="Client-side lead for the surface facilities scope: set the input data, scope of work and preliminary options for KBR (Granherne), reviewed their deliverables and took them through company Technical Authorities and approval by both JV shareholders.",
         challenge="HPHT conditions and an unconventional reservoir with limited operating history meant the facility had to be designed around uncertain fluid and flow behaviour, and the work had to pass from an international contractor to a Russian design institute without losing scope.",
         action=["Collected the input data, wrote the scope of work for KBR (Granherne) and defined the preliminary options.", "Ran regular reviews, including working sessions at KBR in London.", "Pre-reviewed contractor deliverables and routed them to company Technical Authorities and to both JV shareholders for approval.", "Managed the handover of the Pre-FEED packages to a Russian design institute for FEED and detailed design, and to the SPD project team.", "Organised the FEED-stage HAZOP and closed out its actions."],
         result="Pre-FEED packages for the key EPF units approved and handed over for FEED and detailed design of the $46M appraisal project.",
         insight="kazakhstan"),
    dict(slug="well-pad-siting", n="09", label="Shell JV · Field infrastructure", years="2018–2023",
         title="Well-Pad & Corridor Siting Method",
         teaser="Built an integrated method for choosing well-pad locations and infrastructure corridors that cut lifecycle cost by 10–50%.",
         metric="10–50%", metric_l="lifecycle cost<br>reduction", big="10–50% lifecycle cost reduction depending on the case, with corridor length down 15–35% and earthworks down 10–30%.",
         tags=["Concept Select", "Field Infrastructure", "Method"],
         meta=[("Client", "Salym Petroleum Development (Shell JV)"), ("Period", "2018–2023"), ("Role", "Senior Concept Engineer"), ("Gate", "Decision Review Board")],
         context="Well-pad locations had historically been set mainly by the well pattern. That worked for simple structures, but with horizontal drilling and more complex topography it was pushing unit technical cost up and development efficiency down.",
         role="Senior Concept Engineer: led a cross-discipline group across geology, drilling, infrastructure, economics and legal, and designed the evaluation framework.",
         challenge="Hit drilling and geology targets at minimum lifecycle cost, within environmental and land-allocation limits, while balancing technical achievability against economics under high input-data uncertainty.",
         action=["Set up a group across geology, drilling, infrastructure, economics and legal.",
                 "Built an evaluation framework with more than 20 parameters: horizontal section length, entry angle, logistics, crossings, land-allocation limits, CAPEX and OPEX.",
                 "Generated 9 to 30 alternative pad locations per case, ranked them and shortlisted the top 3 to 5 with GIS models, cost models and scenario analysis.",
                 "Produced a recommended and an alternative option with quantified savings per driver and aligned them at the DRB."],
         result="10–50% lifecycle cost reduction depending on the case; corridor length down 15–35% and earthworks down 10–30%. The method gave faster alignment between technical and economic teams and more predictable budgets.",
         insight="integrated-fd"),
]


def case_card(c, full=False, num=True):
    cls = "case feature" if c.get("feature") else "case"
    n = f'{c["n"]} · ' if num else ""
    return (f'<a class="{cls}" href="/cases/{c["slug"]}/"><small>{n}{c["label"].upper()}{" · " + c["years"].upper() if c["years"] else ""}</small>'
            f'<h3>{c["title"]}</h3><p>{c["teaser"]}</p>'
            f'<div class="result"><b>{c["metric"]}</b><span>{c["metric_l"]}</span></div>'
            + (f'<div class="tags">{"".join(f"<i>{t}</i>" for t in c["tags"])}</div>' if full else "")
            + '<span class="more">Read case →</span></a>')


# ---------------- case figures ----------------
_gas = [.84, .79, .77, .73, .76, 1.05, 1.57, 1.77, 1.64, 1.8, 2.01, 2.15, 2.05, 1.54, 1.06, .68, .45]
_pts = " ".join(f"{60 + i * 47.5:.1f},{280 - v / 2.3 * 250:.1f}" for i, v in enumerate(_gas))
FIGURES = {
    "network-models": ''.join(f'''<figure class="case-fig"><figcaption>{cap}</figcaption><a class="zoom" href="/img/cases/{f}.webp" target="_blank" rel="noopener"><img src="/img/cases/{f}.webp" alt="{cap}" loading="lazy" width="1600" height="{h}"></a><p class="fig-note">Topology only: labels, names and pressures removed. Illustrative.</p></figure>'''
        for cap, f, h in [("Water injection network model: two independent high-pressure systems", "network-water-injection", 777),
                          ("Oil gathering network model, pad level", "network-gathering", 753),
                          ("Gathering network model built in PIPESIM, earlier project", "network-pipesim", 1394)]),
    "apg-pre-feed": f'''<figure class="case-fig"><figcaption>Gas loading against installed capacity over the life of field</figcaption>
<svg viewBox="0 0 860 330" role="img" aria-label="Gas loading peaks at 2.15 times installed capacity around year 12 and falls back below 1 by year 15">
<line x1="60" y1="280" x2="820" y2="280" class="ax"/><line x1="60" y1="30" x2="60" y2="280" class="ax"/>
<g class="lab"><text x="30" y="284">0</text><text x="26" y="228">0.5</text><text x="26" y="175">1.0</text><text x="26" y="120">1.5</text><text x="26" y="65">2.0</text>
<text x="60" y="300" text-anchor="middle">Y1</text><text x="250" y="300" text-anchor="middle">Y5</text><text x="440" y="300" text-anchor="middle">Y9</text><text x="630" y="300" text-anchor="middle">Y13</text><text x="820" y="300" text-anchor="middle">Y17</text>
<text x="440" y="322" text-anchor="middle">project year (life of field)</text></g>
<line x1="60" y1="171.3" x2="820" y2="171.3" class="cap"/><text x="70" y="164" class="lab">installed capacity = 1.0</text>
<line x1="250" y1="30" x2="250" y2="280" class="fix"/><text x="256" y="250" class="fixt">pre-separation gas takeoff</text>
<polyline points="{_pts}" class="load"/>
<circle cx="582.5" cy="46.2" r="4.5" class="pk"/><text x="582.5" y="36" text-anchor="middle" class="pkt">peak 2.15×</text>
</svg>
<table><thead><tr><th>Debottlenecking option</th><th>Relative CAPEX</th><th>At peak gas-oil ratio</th><th>Verdict</th></tr></thead><tbody>
<tr><td>Compact pre-separation gas takeoff</td><td>1.0×</td><td>stable</td><td><b>selected</b></td></tr>
<tr><td>Three-phase separator train</td><td>~3.1×</td><td>unstable</td><td>rejected</td></tr>
<tr><td>Gas–liquid separator train</td><td>~4.5×</td><td>unstable</td><td>rejected</td></tr>
</tbody></table>
<p class="fig-note">Illustrative figures: loading fractions, ratios and relative CAPEX only. No asset name, contractor or absolute costs.</p></figure>''',
}

for i, c in enumerate(CASES):
    prev_c, next_c = CASES[i - 1], CASES[(i + 1) % len(CASES)]
    meta = "".join(f"<div><span>{k}</span><b>{v}</b></div>" for k, v in c["meta"])
    actions = "".join(f"<li>{a}</li>" for a in c["action"])
    body = f'''<section class="hero small"><div class="container"><p class="eyebrow"><a href="/cases/">Cases</a> / {c["n"]} · {c["label"]}</p>
<h1 class="page">{c["title"]}</h1><p class="lead">{c["teaser"]}</p><div class="case-meta">{meta}</div></div></section>
<section class="section tight" style="border-top:0"><div class="container narrow">
<div class="big-result"><b>{c["metric"]}</b><span>{c["big"]}</span></div>
<div class="story"><div><h4>Context</h4><p>{c["context"]}</p></div><div><h4>Role</h4><p>{c["role"]}</p></div>
<div><h4>Challenge</h4><p>{c["challenge"]}</p></div><div><h4>Action</h4><ul>{actions}</ul></div>
<div><h4>Result</h4><p>{c["result"]}</p></div></div>{FIGURES.get(c["slug"], "")}
<div class="tags" style="margin:30px 0 50px">{"".join(f"<i>{t}</i>" for t in c["tags"])}</div>
<div style="margin-bottom:50px">@@RELATED:{c["insight"]}@@</div>
<div class="pager"><a href="/cases/{prev_c["slug"]}/"><small>← Previous case</small><b>{prev_c["title"]}</b></a><a href="/cases/{next_c["slug"]}/"><small>Next case →</small><b>{next_c["title"]}</b></a></div>
</div></section>'''
    page(f"cases/{c['slug']}", c["title"], c["teaser"], body, "/cases/", seo=CASE_SEO.get(c["slug"]))

page("cases", "Cases", "Selected cases in concept development, brownfield optimisation and project decision support.",
     f'''<section class="hero small"><div class="container"><p class="eyebrow">Selected cases</p><h1 class="page">Selected cases.</h1>
<p class="lead">{NUM[len(CASES)]} cases from concept development, brownfield optimisation and project decision support. Each one: the context, my role, what was hard, what I did and what changed.</p></div></section>
<section class="section tight" style="border-top:0"><div class="container"><div class="case-grid">{"".join(case_card(c, True) for c in CASES)}</div></div></section>''',
     "/cases/")

# ---------------- INSIGHTS ----------------
import math, datetime
ARTICLES = {
 "west-qurna-2": dict(t="Chevron Signs for West Qurna-2. The 800,000 b/d Plateau Has Already Been Cut Twice.", tag="Iraq · West Qurna-2", d="17 Dec 2026", w=1650, u="",
   s="West Qurna-2's 800,000 b/d target is its third plateau, after 1.8 and 1.2 million b/d. What the term sheet changes and what still binds: water, gas, export."),
 "philippines-energy-system-2026": dict(t="The Philippine Power System: 28 GW Installed, and All Three Grids Still Hit Red Alert in 2026", tag="Philippines · Power system", d="15 Dec 2026", w=2315, u="",
   s="28 GW installed against a 20 GW peak, yet every main grid went on red alert in 2026. Where each grid binds, what the project pipeline is worth at the evening peak, and where gas and Malampaya Phase 4 fit."),
 "lukoil-international": dict(t="A US Consortium Signed for Lukoil's $16B Portfolio. What It Signed For Is a Carve-Out, Not a Takeover.", tag="Iraq · Kazakhstan · Lukoil", d="26 Nov 2026", w=1703, u="",
   s="The Eldridge-DFC deal buys a portfolio whose interfaces were built around a Russian parent. West Qurna-2 is gone, Kazakhstan is open, and OFAC's test is not yet met."),
 "ram-before-feed": dict(t="The Capacity That Survives a Failure Is Chosen at Concept Stage", tag="Gulf · RAM", d="15 Nov 2026", w=3330, u="",
   s="What Habshan, Barzan and Pearl GTL show about train count, design margin and spares, and how to price them before FEED."),
 "comp6-staircase": dict(t="A Plateau Is a Staircase, Not a Step", tag="Qatar · North Field", d="12 Nov 2026", w=2185, u="https://www.linkedin.com/feed/update/urn:li:activity:7526486199948054528/",
     s="QatarEnergy's COMP6 is one more step in a programme of offshore compression. Each tranche takes six to seven years from concept decision to installation, and the binding constraint is now the installation window."),
 "eridu": dict(t="Chevron Is Getting West Qurna-2. Iraq's Biggest Discovery in 20 Years Is Not in the Deal.", tag="Iraq · Eridu", d="9 Nov 2026", w=1109, u="",
   s="Eridu holds 12.9 billion barrels, yet it is not in the Chevron deal. The binding constraint has moved from the reservoir to execution, counterparty, fiscal terms and export."),
 "adnoc-tender-wave": dict(t="A Tender Wave Is Only as Fast as Its Slowest FEL", tag="UAE · ADNOC", d="5 Nov 2026", w=1507, u="",
   s="ADNOC has set its 2027 tender list and is cutting tender cycles by 40%. How mature each scope is remains undisclosed, and that decides whether the schedule holds."),
 "kurdamir": dict(t="Kurdamir, a concept check before FEED", tag="Kurdistan · Kurdamir", d="26 Oct 2026", w=1836, u=PULSE+"linkedin-article-kurdamir-concept-check-before-feed-evgeny-maradin-x2eqc/",
   s="A concept check of the 2014 Kurdamir development plan on public data. The CPF, not the reservoir, limits the plan; a larger phased concept adds 3.8 billion $ of modelled NPV."),
 "hormuz": dict(t="Around Hormuz, Not Through It: The Bypass Is Now the Constraint", tag="Gulf · Export routes", d="19 Oct 2026", w=2080, u=PULSE+"around-hormuz-through-bypass-now-constraint-evgeny-maradin-dy8tc/",
   s="Gulf exports are back above 80% of pre-war levels, but via bypass routes. An export route is a system of pipeline, storage, terminals and vessels, and each can bind."),
 "kirkuk": dict(t="Kirkuk: The First Barrels Will Be Fast. Their Gas Outlets Will Not.", tag="Iraq · Kirkuk", d="9 Oct 2026", w=1925, u=PULSE+"kirkuk-first-barrels-fast-gas-outlets-evgeny-maradin-ymsoc/",
   s="Kirkuk is going from 320,000 to 420,000 bpd. The first barrels come quickly from existing wells, but the outlets for their gas take years. The real question is sequencing."),
 "pressure": dict(t="Pressure decisions are made in the reservoir – and paid for in the facilities", tag="Framework · UAE / Iraq", d="28 Sep 2026", w=1485, u=PULSE+"pressure-decisions-made-reservoir-paid-facilities-evgeny-maradin-yh2hc/",
   s="Umm Shaif and southern Iraq's seawater project, two sides of the same FEL problem: who owns the pressure-maintenance decision between subsurface and facilities."),
 "kazakhstan": dict(t="Kazakhstan just put 24 blocks on the table. The number that matters isn't 24.", tag="Kazakhstan", d="10 Sep 2026", w=1503, u=PULSE+"kazakhstan-just-put-24-blocks-table-number-matters-isnt-maradin-ihiac/",
   s="An auction of options, not acreage: a cheap entry ticket, an expensive strike price, and constraints that move from geology to wells, surface and export."),
 "shopping-cart": dict(t="The Production Profile Is a Shopping Cart", tag="Framework · Brownfield", d="25 Aug 2026", w=2537, u=PULSE+"production-profile-shopping-cart-evgeny-maradin-fy03c/",
   s="The profile in the corporate plan is a procurement plan for physical capacity. Each barrel has to be bought as water handling, compression, separation or power.", model="production-profile"),
 "kuwait": dict(t="Kuwait's 4 MMbpd target is not a drilling problem", tag="Kuwait", d="17 Aug 2026", w=2453, u=PULSE+"kuwaits-4-mmbpd-target-drilling-problem-evgeny-maradin-k3frc/",
   s="From 2.72 to 4.0 MMbpd is a system integration problem. Gas handling already caps crude output, and the next bottleneck is created by today's investment."),
 "iraq-deals": dict(t="What Iraq's 2026 deals are really about", tag="Iraq", d="11 Aug 2026", w=2153, u=PULSE+"what-iraqs-2026-deals-really-evgeny-maradin-21pac/",
   s="Five companies, five different strategies, one common logic behind the wave of upstream agreements signed in Iraq this year."),
 "portfolio-risk": dict(t="Portfolio integration risk: The uncertainty nobody owns", tag="Framework · Portfolio", d="28 Jul 2026", w=1263, u=PULSE+"portfolio-integration-risk-uncertainty-nobody-owns-evgeny-maradin-ht6rf/",
   s="The risk that sits between projects: shared infrastructure, execution capacity and capital that no single project team is accountable for."),
 "kurdistan": dict(t="The industry spent a decade reducing engineering uncertainty. Kurdistan added two more variables.", tag="Kurdistan", d="21 Jul 2026", w=1595, u=PULSE+"industry-spent-decade-reducing-engineering-kurdistan-added-maradin-vmj8f/",
   s="Project value depends on more than reserves. In Kurdistan, two variables outside engineering can make or break the investment case."),
 "iraq-cycle": dict(t="Iraq's next upstream cycle", tag="Iraq · White paper", d="9 Jul 2026", w=2965, u=PULSE+"iraqs-next-upstream-cycle-evgeny-maradin-pdmhf/",
   s="A white paper on brownfield redevelopment, infrastructure constraints and why program integration, not individual projects, decides value in Iraq's new cycle."),
 "integrated-fd": dict(t="Integrated Field Development Is Not About Building Facilities. It Is About Managing Constraints.", tag="Framework · Concept Select", d="25 Jun 2026", w=1126, u=PULSE+"integrated-field-development-building-facilities-managing-maradin-yezuc/",
   s="Why synchronisation, not infrastructure, determines project value long before first oil."),
 "oman": dict(t="Oman's 2026 Onshore Licensing Round: Five Blocks, Three Failed Campaigns", tag="Oman", d="14 Apr 2026", w=1922, u=PULSE+"omans-2026-onshore-licensing-round-five-blocks-three-failed-maradin-j7i3c/",
   s="Block-by-block history, the brownfield-adjacent versus greenfield split, and what it means for FEL scope and the timing of front-end hiring."),
 "me-brownfields": dict(t="Unlocking Middle East Brownfields: The Early-Phase Decisions That Make or Break a Project", tag="Framework · Brownfield", d="28 Nov 2025", w=1238, u=PULSE+"unlocking-middle-east-brownfields-early-phase-make-break-maradin-prvpe/",
   s="Lessons from 50+ early-phase projects on mature and new onshore assets: the decisions that set a brownfield project's outcome before FEED."),
 "digital-oilfield": dict(t="Oilfield Development System: Bridging Engineering and Digital Intelligence", tag="Digital", d="21 Oct 2025", w=806, u=PULSE+"oilfield-development-system-bridging-engineering-digital-maradin-isame/",
   s="Lessons from building a digital oilfield MVP that linked SmartField data, PETEX GAP models and GIS with field systems."),
}
HOME_INSIGHTS = ["kurdamir", "adnoc-tender-wave", "kuwait"]
ORDER = ["west-qurna-2","philippines-energy-system-2026","lukoil-international","ram-before-feed","comp6-staircase","eridu","adnoc-tender-wave","kurdamir","hormuz","kirkuk","pressure","kazakhstan","shopping-cart","kuwait","iraq-deals","portfolio-risk","kurdistan","iraq-cycle","integrated-fd","oman","me-brownfields","digital-oilfield"]
FRAMEWORK_KEYS = ["shopping-cart","pressure","integrated-fd","portfolio-risk","me-brownfields"]
MODELS = [
 # page=: a full model page that lives next to its article; the card links straight to it, no iframe wrapper
 dict(slug="philippines-energy-system", t="Philippine power system: map, fuel balances and 2030 outlook",
      u="/insights/philippines-energy-system-2026/model/", page="/insights/philippines-energy-system-2026/model/",
      s="Assets, fuel balances and 25 announced projects across Luzon, the Visayas and Mindanao: where each grid binds now and which projects move it by 2030.",
      related="philippines-energy-system-2026"),
 dict(slug="ram-across-fel", t="RAM across FEL: train count, margin and spares", u="/models/ram-across-fel/",
      s="Eight compression train layouts for a 500 MMscfd gas plant. Base view gives the decision in two minutes; Advanced adds every input, six robustness checks and a FEED Monte Carlo.", seo_s="Eight compression train layouts for a 500 MMscfd gas plant: a two-minute base decision, plus every input, six robustness checks and a FEED Monte Carlo.", related="ram-before-feed", note="Illustrative screening inputs, not OREDA, vendor or risk-study data. Method follows ISO 20815 and ISO 15663."),
 dict(slug="production-profile", t="Production profile as a shopping cart", u="/models/production-profile/",
      s="Move water cut, target rate and availability and watch the binding surface constraint migrate: water handling, compression, separation, power.", related="shopping-cart"),
 dict(slug="eor-constraint-migration", t="EOR constraint migration", u="/models/eor-constraint-migration/",
      s="Polymer flooding on a light-oil carbonate: concentration, injectivity limit, surface de-rating, CAPEX and NPV on one screen.", related=None),
 dict(slug="kuwait-constraint-map", t="Kuwait 4 MMbpd: system constraint map", u="/models/kuwait-constraint-map/",
      s="Four system layers from reservoir to export. Click each layer to see where the binding constraint sits and how it migrates as capacity is added.", related="kuwait", note="Built on public data from KPC's 2025/26 annual reporting. An analytical view, not an official forecast."),
 # demo=True: a 3D demonstrator, too heavy for an iframe; its page shows a screenshot and a start button; the language switch is in the game menu
 dict(slug="oilfield-shift", pic="oilfield-shift-2", t="Oilfield Shift: isolation and permits in 3D", u="/models/oilfield-shift/", demo=True, kind="3D DEMONSTRATOR", more="Open the demonstrator →",
      s="A 3D maintenance shift on an oilfield: find the fault, accept the work order, isolate, bleed down, repair and restart. Skip a step and see what it costs.",
      seo_s="A 3D maintenance shift on an oilfield in your browser: find the fault, isolate, bleed down, repair, restart, and check a hot work permit.", related=None,
      note="A simplified demonstrator on a fictional site. It does not replace site procedures or training."),
]
IMG_DIR = os.path.join(OUT, "img", "insights")


# bump when a cover image is replaced under the same file name (browsers cache /img/* for 7 days)
COVER_V = {"lukoil-international": "2", "west-qurna-2": "2"}
def cover(key):
    if not os.path.exists(os.path.join(IMG_DIR, key + ".webp")):
        return None
    return f"/img/insights/{key}.webp" + (f"?v={COVER_V[key]}" if key in COVER_V else "")


def mins(w):
    return max(3, math.ceil(w / 230))


def art_card(key, size=""):
    a = ARTICLES[key]; img = cover(key)
    pic = (f'<img src="{img}" alt="" loading="lazy" width="800" height="449">' if img
           else f'<div class="ph"><span>{a["tag"].split(" · ")[0]}</span></div>')
    if key in ARTICLE_MD:  # full text hosted on this site
        href, more = f'href="/insights/{key}/"', "Read article →"
    else:
        href, more = f'href="{a["u"]}" target="_blank" rel="noopener"', "Read on LinkedIn ↗"
    return (f'<a class="acard {size}" {href}><div class="pic">{pic}</div>'
            f'<div class="abody"><small>{a["tag"].upper()} · {a["d"].upper()} · {mins(a["w"])} MIN</small><b>{a["t"]}</b><p>{a["s"]}</p><span class="more">{more}</span></div></a>')


# ---------------- full article texts (content/articles/<key>.md, copied verbatim from LinkedIn) ----------------
import re, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Articles added as a single file (content/articles/<key>.md) without editing this script,
# e.g. by the ChatGPT writer workflow: front matter must carry title, date (YYYY-MM-DD),
# tag ("Region · Topic") and summary (card text, <= 160 chars); optional url (LinkedIn),
# seo_title (<= 48 chars), seo_description (<= 160), keywords. Newest date goes first.
_AUTO_SEO = {}
import datetime as _dt
_adir = os.path.join(ROOT, "content", "articles")
for _f in sorted(os.listdir(_adir)) if os.path.isdir(_adir) else []:
    _k = _f[:-3]
    if not _f.endswith(".md") or _k in ARTICLES:
        continue
    _t = open(os.path.join(_adir, _f), encoding="utf-8").read()
    _fm, _body = _t.split("\n---\n", 1)
    _m = dict(re.findall(r'^(\w+): "?(.*?)"?$', _fm.strip("-\n"), re.M))
    _miss = [x for x in ("title", "date", "tag", "summary") if not _m.get(x)]
    assert not _miss, f"content/articles/{_f}: front matter needs {_miss}"
    _d = _dt.date.fromisoformat(_m["date"])
    _words = len(re.sub(r"<[^>]+>|\]\([^)]*\)", " ", _body).split())
    ARTICLES[_k] = dict(t=_m["title"], tag=_m["tag"], d=f"{_d.day} {_d.strftime('%b %Y')}", w=_words,
                        u=_m.get("url", ""), s=_m["summary"])
    _AUTO_SEO[_k] = (_m.get("seo_title") or None, _m.get("seo_description") or None)
    _pos = next((i for i, k in enumerate(ORDER) if os.path.exists(os.path.join(_adir, k + ".md"))
                 and _dt.date.fromisoformat(dict(re.findall(r'^(\w+): "?(.*?)"?$', open(os.path.join(_adir, k + ".md"), encoding="utf-8").read().split("\n---\n", 1)[0].strip("-\n"), re.M)).get("date", "1900-01-01")) <= _d), len(ORDER))
    ORDER.insert(_pos, _k)
ARTICLE_MD = {}
for _k in ARTICLES:
    _p = os.path.join(ROOT, "content", "articles", _k + ".md")
    if os.path.exists(_p):
        _t = open(_p, encoding="utf-8").read()
        _fm, _body = _t.split("\n---\n", 1)
        _meta = dict(re.findall(r'^(\w+): "?(.*?)"?$', _fm.strip("-\n"), re.M))
        ARTICLE_MD[_k] = (_meta, _body.strip("\n"))
_IMG_SIZES = json.load(open(os.path.join(ROOT, "tools", "img_sizes.json"), encoding="utf-8"))
# images added without a size entry (e.g. uploaded through GitHub): read their size from the file
for _dp, _dn, _fn in os.walk(os.path.join(ROOT, "web", "img", "insights")):
    for _f in _fn:
        _src = "/" + os.path.relpath(os.path.join(_dp, _f), os.path.join(ROOT, "web")).replace(os.sep, "/")
        if _f.endswith(".webp") and _src not in _IMG_SIZES:
            from PIL import Image as _Im
            with _Im.open(os.path.join(_dp, _f)) as _im:
                _IMG_SIZES[_src] = list(_im.size)
            open(os.path.join(ROOT, "tools", "img_sizes.json"), "w", encoding="utf-8").write(json.dumps(_IMG_SIZES, indent=0, sort_keys=True) + "\n")
# search titles (title + " | Evgeny Maradin" <= 65) and descriptions (<= 160) for article pages
ART_SEO = {
    "west-qurna-2": ("Chevron West Qurna-2: A Plateau Cut Twice",
        "Chevron's West Qurna-2 term sheet targets 800,000 b/d, the field's third plateau after 1.8 and 1.2 million b/d. What profit-sharing changes and what binds."),
    "philippines-energy-system-2026": ("Philippine Power System: 3 Grids on Red Alert",
        "28 GW installed, a 20 GW peak, and all three Philippine grids on red alert in 2026. Availability, fuel fit, the project pipeline to 2030 and where gas fits."),
    "lukoil-international": ("Lukoil Boehly Deal: A Carve-Out, Not a Takeover",
        "Eldridge-DFC signed for Lukoil's $16B portfolio. West Qurna-2 is gone, Kazakh stakes are open, OFAC's test is unmet. Five interfaces that set the value."),
    "ram-before-feed": ("RAM Before FEED: Train Count, Margin, Spares",
                        "What survives a failure is set at concept stage. Train count, design margin and spares priced at FEL 1, FEL 2 and FEED, with an interactive model."),
    "comp6-staircase": ("QatarEnergy COMP6: A Compression Staircase",
        "COMP6 is one more step in North Field compression. Concept-to-installation runs 6-7 years; the installation window is now the binding constraint."),
    "eridu": ("Eridu: Not in Chevron's West Qurna-2 Deal",
              "Chevron is getting West Qurna-2. Eridu, 12.9 billion barrels from the same seller, is not in the deal. Why delivery certainty, not resource, sets the price."),
    "adnoc-tender-wave": ("ADNOC 2027 Tenders: What Is on the List",
        "ADNOC's 2027 tender list: four upstream scopes, 40% shorter tender cycles, no FEED status disclosed. What it means for schedules, plus a five-question RFP test."),
    "kurdamir": ("Kurdamir: A Concept Check Before FEED",
                 "A concept check of the 2014 Kurdamir plan on public data: the plant, not the reservoir, limits it, and a phased larger concept adds 3.8 billion $ of NPV."),
    "hormuz": ("Around Hormuz: The Bypass Is Now the Constraint",
               "Gulf exports recovered via bypass routes. An export route is pipeline, storage, terminals and vessels, and any of them can become the binding constraint."),
    "kirkuk": ("Kirkuk: Fast First Barrels, Slow Gas Outlets",
               "Kirkuk is going from 320,000 to 420,000 bpd. Early barrels come quickly from existing wells; gas outlets take years. The real question is sequencing."),
    "pressure": ("Pressure Decisions: Reservoir vs Facilities", None),
    "kazakhstan": ("Kazakhstan's 24 Blocks: Options, Not Acreage", None),
    "kuwait": ("Kuwait 4 MMbpd: Not a Drilling Problem", None),
    "portfolio-risk": ("Portfolio Integration Risk Nobody Owns", None),
    "kurdistan": ("Kurdistan and Delivery Certainty in Upstream", None),
    "integrated-fd": ("Integrated Field Development and Constraints", None),
    "oman": ("Oman 2026 Onshore Bid Round: Five Blocks", None),
    "me-brownfields": ("Middle East Brownfields: Decisions Before FEED", None),
    "digital-oilfield": ("Digital Oilfield at Salym: Lessons Learned", None),
    "iraq-cycle": ("Iraq's Next Upstream Investment Cycle", None),
    "iraq-deals": ("Iraq's 2026 Upstream Deals: Five Strategies", None),
}
ART_SEO.update({k: v for k, v in _AUTO_SEO.items() if any(v)})


def _inline(s):
    """Markdown inline subset used by the LinkedIn exports: links, bold, italic, line breaks."""
    links = []

    def keep(m):
        url = m.group(2)
        ext = url.startswith("http")
        links.append(f'<a href="{html.escape(url)}"' + (' target="_blank" rel="noopener"' if ext else "") + f'>{_inline(m.group(1))}</a>')
        return f"\x00{len(links) - 1}\x00"
    s = re.sub(r"\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)\)", keep, s)
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*\*(\S(?:.*?\S)?)\*\*\*", r"<b><i>\1</i></b>", s)
    s = re.sub(r"\*\*(\S(?:.*?\S)?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<![\*\w])\*(\S(?:.*?\S)?)\*(?![\*\w])", r"<i>\1</i>", s)
    s = s.replace("  \n", "<br>").replace("\n", " ")
    return re.sub(r"\x00(\d+)\x00", lambda m: links[int(m.group(1))], s)


def md_to_html(md):
    out = []
    for blk in re.split(r"\n{2,}", md.strip()):
        lines = blk.split("\n")
        if blk.strip() == "---":
            out.append("<hr>")
        elif blk.startswith(":::glance"):  # "At a glance" key-facts box: lines starting with "- " until ":::"
            items = [l[2:] for l in lines if l.startswith("- ")]
            out.append('<aside class="glance"><p class="eyebrow">At a glance</p><ul>' + "".join(f"<li>{_inline(t)}</li>" for t in items) + "</ul></aside>")
        elif blk.lstrip().startswith(("<figure", "<div", "<table", "<svg")):  # raw HTML exhibit, passed through
            out.append(blk)
        elif re.match(r"#{1,6} ", blk):
            n = min(max(len(blk) - len(blk.lstrip("#")), 2), 4)
            out.append(f"<h{n}>{_inline(blk.lstrip('#').strip())}</h{n}>")
        elif blk.startswith("![") and re.match(r"!\[(.*?)\]\((.*?)\)$", lines[0]):
            alt, src = re.match(r"!\[(.*?)\]\((.*?)\)$", lines[0]).groups()
            w, h = _IMG_SIZES.get(src, (1200, 675))
            cap = lines[1].strip("*").strip() if len(lines) > 1 else ""
            img = f'<img src="{html.escape(src)}" alt="{html.escape(alt or cap)}" loading="lazy" width="{w}" height="{h}">'
            if w >= 1200:  # large exhibit: tap to open full size
                img = f'<a class="zoom" href="{html.escape(src)}" target="_blank" rel="noopener">{img}</a>'
            out.append(f"<figure>{img}"
                       + (f"<figcaption>{_inline(cap)}</figcaption>" if cap else "") + "</figure>")
        elif all(l.startswith("> ") or l == ">" for l in lines):
            out.append(f"<blockquote><p>{_inline(chr(10).join(l[2:] for l in lines))}</p></blockquote>")
        elif all(l.startswith("- ") for l in lines):
            out.append("<ul>" + "".join(f"<li>{_inline(l[2:])}</li>" for l in lines) + "</ul>")
        elif all(re.match(r"\d+\. ", l) for l in lines):
            start = int(lines[0].split(".")[0])
            out.append(f'<ol{" start=%d" % start if start != 1 else ""}>' + "".join(f"<li>{_inline(l.split('. ', 1)[1])}</li>" for l in lines) + "</ol>")
        else:
            out.append(f"<p>{_inline(blk)}</p>")
    return "\n".join(out)


def art_grid(keys, cls="agrid"):
    return f'<div class="{cls}">' + "".join(art_card(k) for k in keys) + "</div>"


# The demonstrator page: a silent looping tour of the game with subtitles, sound on request. Wide cut for computers, tall cut with touch controls for phones.
# Files: web/models/oilfield-shift/assets/film/tour-1-{w,t}.mp4 (made with OilfieldGame/tools/teaser/tour.js and tour.py); a changed video needs a new number, the folder is cached for 7 days.
TOUR = '''<div id="tour" style="position:relative;border:1px solid var(--ink);background:#14191c;cursor:pointer"><video id="tourv" muted loop playsinline preload="metadata" aria-label="Tour of the game: running to the separator, the work order, valves, the flow diagram, tightening bolts, the leak test" style="display:block;width:100%;height:auto;aspect-ratio:1280/720"></video><button id="tours" type="button" aria-pressed="false" style="position:absolute;right:12px;bottom:12px;min-height:44px;padding:0 16px;border:0;background:#f2efe6;color:#14191c;font:600 15px/1 inherit;font-family:inherit;cursor:pointer">Sound on</button></div>
<noscript><img style="display:block;width:100%;height:auto" src="/img/insights/oilfield-tour-1-w.webp" alt="Running to separator V-1: the map, the work card and the path on the ground" width="1280" height="720"></noscript>
<script>(function(){var v=document.getElementById("tourv"),b=document.getElementById("tours"),t=matchMedia("(max-width:700px)").matches?"t":"w",still=matchMedia("(prefers-reduced-motion:reduce)").matches;
if(t==="t"){v.style.aspectRatio="786/1330";b.style.position="static";b.style.width="100%"}v.poster="/img/insights/oilfield-tour-1-"+t+".webp";v.src="/models/oilfield-shift/assets/film/tour-1-"+t+".mp4";v.muted=true;if(!still){v.autoplay=true;var p=v.play();if(p)p.catch(function(){})}
document.getElementById("tour").onclick=function(){if(v.muted||v.paused){v.muted=false;v.currentTime=0;var p=v.play();if(p)p.catch(function(){})}else v.muted=true;var on=!v.muted;b.textContent=on?"Sound off":"Sound on";b.setAttribute("aria-pressed",on)};
if("IntersectionObserver"in window)new IntersectionObserver(function(e){if(!e[0].isIntersecting)v.pause();else if(!still||!v.muted){var p=v.play();if(p)p.catch(function(){})}},{threshold:.15}).observe(v)})()</script>'''

def model_card(m):
    return (f'<a class="acard dark" href="{m.get("page", f"/insights/models/{m['slug']}/")}"><div class="pic"><img src="/img/insights/model-{m.get("pic", m["slug"])}.webp" alt="" loading="lazy" width="800" height="450"></div>'
            f'<div class="abody"><small>{m.get("kind", "INTERACTIVE MODEL")}</small><b>{m["t"]}</b><p>{m["s"]}</p><span class="more">{m.get("more", "Open the model →")}</span></div></a>')


def related(key):
    return f'<p class="eyebrow" style="margin-top:10px">Related reading</p>{art_grid([key], "agrid one")}'


for m in MODELS:
    if m.get("page"):  # standalone model page, built by hand
        continue
    rel = related(m["related"]) if m["related"] else ""
    if m.get("demo"):
        page(f"insights/models/{m['slug']}", m["t"], m["seo_s"],
             f'''<section class="hero small"><div class="container"><p class="eyebrow"><a href="/insights/">Insights</a> / 3D demonstrator</p><h1 class="page">{m["t"]}</h1>
<p class="lead">{m["s"]}</p>
<div class="actions"><a class="button primary" href="{m["u"]}">Start</a></div>
<p class="avail"><b>This is a demonstrator. It contains simplifications, assumptions and inaccuracies</b> and does not replace site procedures or training. Runs in the browser on a computer or a phone; the first load is about 10 to 15 MB.</p></div></section>
<section class="section tight" style="border-top:0;padding-top:0"><div class="container">{TOUR}
<div class="prose" style="margin-top:40px"><h2>Why it is here</h2>
<p>At concept stage, isolation, standby capacity and trip logic are decisions on paper. Here you can feel what they cost in operation.</p>
<p>If you are weighing decisions like these on a brownfield or early-phase scope, <a href="/contact/">let’s talk it through</a>.</p>
<h2>What you do in a shift</h2>
<ul><li><b>Work order first.</b> Equipment cannot be opened until the order with its hazards, isolations and PPE is accepted.</li>
<li><b>Isolate in the right sequence.</b> Lock out and tag, close the block valves, bleed down, test the air. For the separator level control valve: open the bypass, isolate both sides, drain.</li>
<li><b>Keep the oil moving.</b> The separator, the heater and the export pump each have a standby. Switch over and watch rate, pressure, level and temperature respond on the flow diagram.</li>
<li><b>Hot work permit.</b> With the welding crew, check eight lines of the permit against the site before striking the arc.</li>
<li><b>Restart.</b> Leak test, guards back on, correct valve line-up, then start.</li></ul>
<h2>What is simplified</h2>
<ul><li><b>The site is fictional.</b> Layout, spacing and equipment do not describe any real facility.</li>
<li><b>Setpoints, rates and durations are typical values chosen for the game,</b> not design data. Water cut is not modelled: all liquid counts as oil.</li>
<li><b>Time is compressed.</b> A 12-hour shift takes 11 to 14 minutes, and the fire watch after welding takes seconds instead of hours.</li>
<li><b>Roles are combined.</b> One person accepts the order, isolates, tests the air, repairs and restarts. On a real site these duties are separated.</li>
<li><b>The sequences follow general engineering practice.</b> They were not verified against a particular regulation, standard or company procedure.</li></ul>
<p>Found a mistake? <a href="/contact/">Tell me</a> and I will correct it.</p>
<h2>Full screen</h2>
<p>On a computer press G. On Android the game goes full screen when you start a shift. On iPhone open it in Safari, tap Share, choose “Add to Home Screen” and start it from the icon.</p>
<p>The demonstrator counts anonymous steps, such as shift started or finished. No cookies and no personal data.</p>
<p>Crew bus: based on “Avtozak Draft” by <a href="https://sketchfab.com/3d-models/e9478aef8065474fafa7af4bd4cf36c4" rel="noopener">ilyakapustin</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, modified.</p></div></div></section>''', "/insights/", og=f"{SITE}/img/insights/{m['slug']}-2.webp")
        continue
    page(f"insights/models/{m['slug']}", m["t"], m.get("seo_s", m["s"]),
         f'''<section class="hero small"><div class="container"><p class="eyebrow"><a href="/insights/">Insights</a> / Interactive model</p><h1 class="page">{m["t"]}</h1>
<p class="lead">{m["s"]}</p><p class="avail">{m.get("note", "A mechanism demonstrator calibrated to published analogues, not to any named field.")}</p>
<div class="actions"><a class="button secondary" href="{m["u"]}">Open full screen</a></div></div></section>
<section class="section tight" style="border-top:0;padding-top:0"><div class="container"><div class="embed"><iframe src="{m["u"]}" title="{m["t"]}" loading="lazy"></iframe></div>
<div style="margin-top:50px">{rel}</div></div></section>''', "/insights/")

regional = [k for k in ORDER if k not in FRAMEWORK_KEYS]

# ---------------- NOTES (content/notes/<key>.md: short, evergreen practitioner notes; newest first) ----------------
# front matter: title, date (YYYY-MM-DD), summary (card + search description, <= 160), tag
NOTES = []
_nd = os.path.join(ROOT, "content", "notes")
if os.path.isdir(_nd):
    for _f in sorted(os.listdir(_nd)):
        if not _f.endswith(".md"):
            continue
        _fm, _nb = open(os.path.join(_nd, _f), encoding="utf-8").read().split("\n---\n", 1)
        _m = dict(re.findall(r'^(\w+): "?(.*?)"?$', _fm.strip("-\n"), re.M))
        _m["key"], _m["body"] = _f[:-3], _nb.strip("\n")
        _m["d"] = datetime.date.fromisoformat(_m["date"]).strftime("%-d %b %Y")
        _m["w"] = len(re.findall(r"\w+", _nb))
        NOTES.append(_m)
NOTES.sort(key=lambda n: n["date"], reverse=True)


def note_card(n):
    return (f'<a class="acard note" href="/insights/notes/{n["key"]}/"><div class="abody">'
            f'<small>NOTE · {n["tag"].upper()} · {n["d"].upper()} · {mins(n["w"])} MIN</small><b>{html.escape(n["title"])}</b>'
            f'<p>{html.escape(n["summary"])}</p><span class="more">Read note →</span></div></a>')


for i, n in enumerate(NOTES):
    url = f"{SITE}/insights/notes/{n['key']}/"
    seo_title = n["title"] + " | Evgeny Maradin"
    if len(seo_title) > 65:
        seo_title = n["title"][:65 - len(" | Evgeny Maradin")].rsplit(" ", 1)[0] + " | Evgeny Maradin"
    assert len(n["summary"]) <= 160, (n["key"], len(n["summary"]))
    ld = json.dumps({"@context": "https://schema.org", "@type": "Article", "headline": n["title"][:110],
                     "description": n["summary"], "datePublished": n["date"],
                     "author": {"@type": "Person", "name": "Evgeny Maradin", "url": f"{SITE}/about/"},
                     "image": f"{SITE}/og.png", "mainEntityOfPage": {"@type": "WebPage", "@id": url}, "url": url}, ensure_ascii=False)
    others = "".join(note_card(o) for o in [o for o in NOTES if o is not n][:2])
    more = (f'<section class="section"><div class="container"><p class="eyebrow">More notes</p><div class="agrid two">{others}</div></div></section>'
            if others else
            f'<section class="section"><div class="container"><p class="eyebrow">Related reading</p>{art_grid(ORDER[:2], "agrid two")}</div></section>')
    page(f"insights/notes/{n['key']}", n["title"], n["summary"],
         f'''<article><section class="hero small"><div class="container narrow"><p class="eyebrow"><a href="/insights/">Insights</a> / <a href="/insights/#notes">Notes</a> / {html.escape(n["tag"])}</p>
<h1 class="page article-title">{html.escape(n["title"])}</h1>
<p class="art-meta"><time datetime="{n["date"]}">{n["d"]}</time> · {mins(n["w"])} min read · Evgeny Maradin</p></div></section>
<section class="section tight" style="border-top:0;padding-top:0"><div class="container narrow"><div class="prose">
{md_to_html(n["body"])}
</div>
<div class="art-cta"><p><b>Working on a concept, Pre-FEED or a tender pack?</b> A short call is often enough to see where the gaps are.</p><div class="actions"><a class="button primary" href="/contact/?type=call">Book a free 30-min call</a><a class="button secondary" href="{LI}" target="_blank" rel="noopener">Follow on LinkedIn ↗</a></div></div>
</div></section></article>
{more}''',
         "/insights/", seo=(seo_title, n["summary"]), ld_json=ld)

NOTES_SECTION = (f'<section class="section" id="notes"><div class="container"><div class="section-head"><div><p class="eyebrow">Notes</p><h2>Short notes to keep.</h2></div>'
                 f'<p>Checklists and field notes for concept and Pre-FEED work. Short, practical, not tied to the news.</p></div>'
                 f'<div class="agrid">{"".join(note_card(n) for n in NOTES)}</div></div></section>') if NOTES else ""
TOPICS = [("demo", "3D demonstrator"), ("latest", "Latest")] + ([("notes", "Notes")] if NOTES else []) + [
    ("production", "Production data"), ("models", "Interactive models"), ("frameworks", "Frameworks"), ("regional", "Regional analysis")]
TOPIC_NAV = ('<nav class="topics" aria-label="Insights sections">'
             + "".join(f'<a href="#{a}">{t}</a>' for a, t in TOPICS) + "</nav>")
# analyst note under the production chart: content/production-note.md (front matter: date, data_to; body = paragraphs)
_pn = os.path.join(ROOT, "content", "production-note.md")
PROD_NOTE = ""
if os.path.exists(_pn):
    _fm, _pb = open(_pn, encoding="utf-8").read().split("\n---\n", 1)
    _pm = dict(re.findall(r'^(\w+): ?(.*)$', _fm.strip("-\n"), re.M))
    _d = datetime.date.fromisoformat(_pm["date"])
    PROD_NOTE = (f'<div class="prod-note"><p class="eyebrow">Evgeny&#8217;s note · {_d.strftime("%B %Y")} · data to {html.escape(_pm.get("data_to", ""))}</p>'
                 + md_to_html(_pb) + "</div>")
page("insights", "Insights", "Frameworks, interactive models and regional analysis on FEL, brownfield and upstream development.",
     f'''<section class="hero small"><div class="container"><p class="eyebrow">Insights</p><h1 class="page">From project experience<br>to reusable engineering logic.</h1>
<p class="lead">Frameworks, interactive models and regional analysis. Mostly MENA, always through the lens of early-phase decisions.</p>{TOPIC_NAV}</div></section>
<section class="section" id="demo" style="border-top:0;padding-top:20px"><div class="container"><div class="section-head"><div><p class="eyebrow">3D demonstrator</p><h2>Run a shift on the field.</h2></div><p>Accept the work order, isolate, repair, restart, and watch the process respond. Runs in the browser on a computer or a phone.</p></div><div class="agrid one">{"".join(model_card(m) for m in MODELS if m.get("demo"))}</div></div></section>
<section class="section" id="latest"><div class="container"><div class="section-head"><div><p class="eyebrow">Latest</p><h2>Most recent analysis.</h2></div></div><div class="agrid two">{art_card(ORDER[0])}{art_card(ORDER[1])}</div></div></section>
{NOTES_SECTION}
<section class="section" id="production"><div class="container"><div class="section-head"><div><p class="eyebrow">Production data</p><h2>Who is producing, month by month.</h2></div><p>Crude oil production by country, refreshed monthly. Top producers shown, the rest summed. Filter by period and region; click countries in the table to compare your own selection.</p></div>
<div class="prod" id="prod"><div class="prod-bar"><div class="prod-period" role="group" aria-label="Period"></div>
<label>Region <select class="prod-region"></select></label><label>Show <select class="prod-top"></select></label></div>
<p class="prod-total"></p><p class="prod-auto"></p><div class="prod-chart"><p class="prod-err">Loading production data…</p></div><div class="prod-legend"></div>{PROD_NOTE}
<details class="prod-more" open><summary>All countries <span class="prod-mode"></span><button type="button" class="prod-reset" hidden>Back to top producers</button></summary>
<div class="prod-scroll"><table class="prod-table"><thead><tr><th>#</th><th>Country</th><th>Region</th><th>Latest month</th><th>Last 12 m avg</th><th>vs prior 12 m</th></tr></thead><tbody></tbody></table></div></details>
<p class="prod-src"></p></div></div></section>
<script src="/production.js?v={PJ_V}" defer></script>
<section class="section" id="models"><div class="container"><div class="section-head"><div><p class="eyebrow">Interactive models</p><h2>Move the levers.</h2></div><p>Move the inputs and watch the binding constraint migrate. Open any model to use it full screen.</p></div><div class="agrid two">{"".join(model_card(m) for m in sorted(MODELS, key=lambda m: not m.get("demo")))}</div></div></section>
<section class="section" id="frameworks"><div class="container"><div class="section-head"><div><p class="eyebrow">Frameworks</p><h2>How I approach front-end decisions.</h2></div></div>{art_grid([k for k in FRAMEWORK_KEYS])}</div></section>
<section class="section" id="regional"><div class="container"><div class="section-head"><div><p class="eyebrow">Regional analysis</p><h2>Reading the news as an early-phase engineer.</h2></div><p>Public deals and announcements, and the front-end questions behind them.</p></div>{art_grid([k for k in regional if k not in ORDER[:2]])}</div></section>''',
     "/insights/")

# ---------------- ARTICLE PAGES (/insights/<key>/) ----------------
_GROUP = {"uae": "gulf", "qatar": "gulf", "kuwait": "gulf", "oman": "gulf", "gulf": "gulf", "iraq": "iraq", "kurdistan": "iraq", "kazakhstan": "cis", "framework": "framework"}
def _tags(k):
    return {t.strip().lower() for t in re.split(r"[·/,]", ARTICLES[k]["tag"]) if t.strip()}
def related_articles(key, n=2):
    """Same country/topic first, then same region group, then newest; keeps internal links topical."""
    mine = _tags(key); groups = {_GROUP.get(t) for t in mine} - {None}
    def score(k):
        t = _tags(k)
        return (len(mine & t) * 2 + len(groups & ({_GROUP.get(x) for x in t} - {None})), -ORDER.index(k))
    cand = [k for k in ORDER if k != key and k in ARTICLE_MD]
    return sorted(cand, key=score, reverse=True)[:n]
try:
    _LM_PREV = json.load(open(os.path.join(ROOT, "tools", "lastmod.json"), encoding="utf-8"))
except FileNotFoundError:
    _LM_PREV = {}
ART_IMG = {}  # page url -> cover url, for the image sitemap
for i, key in enumerate(ORDER):
    if key not in ARTICLE_MD:
        continue
    a = ARTICLES[key]; meta, body = ARTICLE_MD[key]
    url = f"{SITE}/insights/{key}/"
    img = cover(key)
    st, sd = ART_SEO.get(key, (None, None))
    seo_title = (st or meta["title"]) + " | Evgeny Maradin"
    seo_desc = sd or a["s"]
    assert len(seo_title) <= 65 and len(seo_desc) <= 160, (key, len(seo_title), len(seo_desc))
    ld = json.dumps({"@context": "https://schema.org", "@type": "Article", "headline": meta["title"][:110],
                     "description": seo_desc, "datePublished": meta["date"],
                     "dateModified": max(meta["date"], _LM_PREV.get(url, {}).get("date", meta["date"])),
                     "articleSection": a["tag"].replace(" · ", ", "), "inLanguage": "en",
                     **({"keywords": meta["keywords"]} if meta.get("keywords") else {}),
                     "author": {"@type": "Person", "name": "Evgeny Maradin", "url": f"{SITE}/about/"},
                     "image": f"{SITE}{img.split('?')[0]}" if img else f"{SITE}/og.png",
                     "mainEntityOfPage": {"@type": "WebPage", "@id": url}, "url": url,
                     **({"isBasedOn": meta["url"]} if meta.get("url") else {})}, ensure_ascii=False)
    if img: ART_IMG[url] = f"{SITE}{img.split('?')[0]}"
    cases_rel = [c for c in CASES if c["insight"] == key]
    models_rel = [m for m in MODELS if m["related"] == key]
    others = related_articles(key)
    rel = ""
    if cases_rel:
        rel += f'<div class="case-grid{" three" if len(cases_rel) > 2 else ""}" style="margin-bottom:28px">{"".join(case_card(c, num=False) for c in cases_rel)}</div>'
    if models_rel:
        rel += f'<div class="agrid two" style="margin-bottom:28px">{"".join(model_card(m) for m in models_rel)}</div>'
    rel += art_grid(others, "agrid two")
    body_html = md_to_html(body)
    page(f"insights/{key}", meta["title"], seo_desc,
         f'''<article><section class="hero small"><div class="container narrow"><p class="eyebrow"><a href="/insights/">Insights</a> / {a["tag"]}</p>
<h1 class="page article-title">{html.escape(meta["title"])}</h1><p class="lead">{a["s"]}</p>
<p class="art-meta"><time datetime="{meta["date"]}">{a["d"]}</time> · {mins(a["w"])} min read · Evgeny Maradin</p></div></section>
<section class="section tight" style="border-top:0;padding-top:0"><div class="container narrow">
{f'<img class="art-cover" src="{img}" alt="{html.escape(meta["title"])}" width="{_IMG_SIZES[img.split('?')[0]][0]}" height="{_IMG_SIZES[img.split('?')[0]][1]}">' if img else ""}
<div class="prose">
{body_html}
</div>
{f'<p class="art-source"><a href="{a["u"]}" target="_blank" rel="noopener">Originally published on LinkedIn ↗</a></p>' if a["u"] else ""}
<div class="art-cta"><p><b>Working on a concept, Pre-FEED or a tender pack?</b> A short call is often enough to see where the gaps are.</p><div class="actions"><a class="button primary" href="/contact/?type=call">Book a free 30-min call</a><a class="button secondary" href="{LI}" target="_blank" rel="noopener">Follow on LinkedIn ↗</a></div></div>
</div></section></article>
<section class="section"><div class="container"><p class="eyebrow">Related reading</p>{rel}</div></section>''',
         "/insights/", seo=(seo_title, seo_desc), og=f"{SITE}{img}" if img else None, ld_json=ld, published=meta["date"])

# ---------------- ADVISORY ----------------
SERVICES = [
    ("01", "Independent FEL / Pre-FEED review", "A second pair of eyes before a gate: are the concept, assumptions and interfaces strong enough for DRB, FEED entry or FID?", ["Gate-readiness review", "Assumption and interface check", "Clear go / fix / stop findings"]),
    ("02", "Concept select & option screening", "Structure the option space, the selection criteria and the economics so the recommended concept survives scrutiny.", ["Option screening", "Selection criteria and scoring", "CAPEX and NPV comparison"]),
    ("03", "Brownfield constraint analysis", "Find the binding constraint in a mature asset (water, gas, power, separation) and sequence what to buy and when.", ["Debottlenecking", "Constraint migration", "Investment sequencing"]),
    ("04", "EPC bid & contract strategy", "When bids land far above the estimate: decompose the gap, quantify risk per package and build renegotiation scenarios.", ["Bid-to-estimate analysis", "Risk allocation", "Renegotiation scenarios"]),
    ("05", "Expert calls", "One-hour calls for investors, consultants and operators on upstream development, brownfield and FEL topics.", ["Directly or via GLG", "Iraq, Kurdistan, Gulf, CIS", "Facilities and gas"]),
    ("06", "FEL & Concept Select workshops", "One- or two-day workshops for engineering teams, built on real gate cases rather than textbook theory.", ["FEL1–FEL2 process", "Concept select in practice", "Decision quality"]),
]
FORMATS = [("Expert call", "1 hour. A focused answer to a specific question.", "Expert call"), ("Review sprint", "1–2 weeks, remote. A written review with findings and recommendations.", "Advisory project"), ("Embedded study lead", "Contract, remote or on-site. Leading a study or FEL phase end to end.", "Advisory project")]
from urllib.parse import quote as _q
quote_url = lambda service, topic="Advisory project": f"/contact/?type=message&topic={_q(topic)}&service={_q(service)}"

page("advisory", "Advisory", "Independent FEL, Pre-FEED and concept select advisory for upstream operators, contractors and investors.",
     f'''<section class="hero small"><div class="container hero-grid"><div><p class="eyebrow">Advisory</p><h1 class="page">Independent front&#8209;end advice.</h1>
<p class="lead">For operators, contractors and investors who need an experienced view before committing to FEED, FID or a contract, without hiring a full team.</p>
<div class="actions"><a class="button primary" href="{quote_url("Project scope")}">Request a quote</a><a class="button secondary" href="{LI}" target="_blank" rel="noopener">LinkedIn profile ↗</a></div></div>
<aside class="metrics"><div><b>50+</b><span>FEL studies led</span></div><div><b>2</b><span>sides: operator &amp; contractor</span></div><div><b>$300M+</b><span>project scale</span></div><div><b>GMT+8</b><span>remote or on-site</span></div></aside></div></section>
<section class="section" style="border-top:0;padding-top:40px"><div class="container"><div class="section-head"><div><p class="eyebrow">What I do</p><h2>Six ways to work together.</h2></div><p>Examples in <a class="textlink" href="/cases/">cases</a>.</p></div>
<div class="services">{"".join(f'<div class="svc"><b>{n}</b><h3>{t}</h3><button type="button" class="svc-toggle" aria-expanded="false">Details</button><div class="svc-more"><p>{d}</p><ul>{"".join(f"<li>— {x}</li>" for x in li)}</ul></div></div>' for n, t, d, li in SERVICES)}</div></div></section>
<section class="section" style="border-top:0;padding-top:20px"><div class="container"><div class="section-head"><div><p class="eyebrow">Recommendations</p><h2>What colleagues say.</h2></div><p><a class="textlink" href="/about/#recommendations">More recommendations →</a></p></div>
<div class="recs two">{"".join(rec_card(r) for r in RECS if r["n"] in ("Nico E. van der Veen", "Runo Mijnarends"))}</div></div></section>
<section class="section"><div class="container"><p class="eyebrow">How it works</p><h2 style="margin-bottom:40px">Three steps, no surprises.</h2>
<ol class="steps"><li><b>Free 30-minute call</b><span>We talk through the asset, the decision and the timeline. No preparation needed.</span></li><li><b>Scope and fixed quote</b><span>Within two working days you get a short scope note with deliverables, timing and a fixed fee or day rate.</span></li><li><b>Work and written result</b><span>Review, screening or study delivered as a written report with findings and recommendations, plus a walk-through call.</span></li></ol></div></section>
<section class="section alt"><div class="container"><p class="eyebrow">Formats</p><h2 style="margin-bottom:40px">From one call to a full study.</h2>
<div class="formats">{"".join(f'<div><b>{t}</b><span>{d}</span><a class="quote" href="{quote_url(t, tp)}">Request a quote →</a></div>' for t, d, tp in FORMATS)}</div>
<p class="terms">Terms: expert calls are charged by the hour, directly or through GLG; review sprints at a fixed fee agreed on scope; embedded study work at a day rate, with travel costs billed separately. The first 30-minute call is free.</p>
<div class="actions"><a class="button primary" href="{quote_url("Project scope")}">Request a quote</a><a class="button secondary" href="/contact/?type=call">Book a free 30-min call</a></div></div></section>''',
     "/advisory/")

# ---------------- ABOUT ----------------
TIMELINE = [
    ("2024 – now", "Independent Upstream Consultant", "Independent · Remote", "Advisory to a Western Siberia operator on gathering and treatment optimisation (2024–2025). Independent concept screening on public data, such as the Kurdamir concept check. FEL screening tools built with AI coding agents. GLG network expert."),
    ("2023 – 2024", "Concept Development Manager", "Salym Petroleum Development", "Led a portfolio of 50+ FEL1–FEL2 and Pre-FEED studies ($1M–$300M+) through Decision Review Board approvals. 10-year surface facilities strategy across six fields. Built and led a team of five senior engineers."),
    ("2017 – 2023", "Senior Concept Engineer", "Salym Petroleum Development (Shell JV)", "Front-End Development Manager on FEL1–FEL2 and Pre-FEED studies up to $300M+. Cross-field integration programme: 57% portfolio CAPEX reduction. Flow assurance at Technical Authority level 2."),
    ("2014 – 2017", "Senior Project Engineer – Facilities", "Gazprom Neft · Project Office Yamal", "Shareholder-side facilities lead for the Yaro-Yakhinskoye oil-rim development (Arcticgas JV, 1.2 Mtpa): concept and Pre-FEED, then oversight of FEED and detailed design by two design institutes, through FID and construction start. First oil 2018."),
    ("2012 – 2014", "Conceptual Design Engineer", "Salym Petroleum Development (Shell JV)", "15 concept studies ($1M–$26M). Client-side lead for KBR (Granherne) on the early production facility of a $46M shale appraisal project. Rolled out the engineering MoC process to the Technical Department."),
    ("2011", "Head of Concept Design", "Rosneft · engineering centre", "Led a team of seven engineers; managed contractor scopes up to $2M; production optimisation and artificial lift selection."),
    ("2008 – 2010", "Concept Engineer", "Rosneft · engineering centre", "Engineering-centre (contractor) side: delivered 10+ greenfield and brownfield concept studies for Rosneft subsidiaries, held the study budget and competed with other centres for scope."),
    ("2007 – 2008", "Senior Field Mechanic (LPG/NGL)", "Rosneft · Krasnodarneftegas", "Four-stage oil–gas separation train feeding a DEG gas treatment plant (dry gas, LPG, stabilised condensate): commissioning of a new pump station, start-up, maintenance and post-incident recovery, including winter operation. Team of 11–13 technicians, zero LTI."),
]
page("about", "About", "Evgeny Maradin: a long career in upstream oil & gas, mostly on the operator side plus a Rosneft engineering centre, focused on FEL1–FEL2, Pre-FEED and brownfield.",
     f'''<section class="hero small"><div class="container about-grid"><div><p class="eyebrow">About</p><h1 class="page">Operator-side engineer<br><em>for the front end.</em></h1>
<p class="lead">A long career in upstream oil &amp; gas on both sides of the table: most of it on the operator side, and three years in Rosneft's in-house engineering centre, delivering concept and Pre-FEED studies for Rosneft subsidiaries as their contractor. Before that, a year in the field as a mechanic on an operating gas-treatment and LPG/NGL complex. I know how a contractor scopes and delivers a study, and what an operator needs to take it through a gate. My focus is the phase where project value, constraints and decision logic are set: FEL1–FEL2, Pre-FEED and brownfield development.</p>
<p class="avail"><b>Seeking a full-time role:</b> permanent, contract or rotational · ready to relocate (Middle East, Africa, Southeast Asia, Central Asia) or work remotely · available immediately · based in the Philippines</p>
<div class="actions"><a class="button primary" href="/docs/evgeny-maradin-cv.pdf" target="_blank" rel="noopener">Download CV (PDF)</a><a class="button secondary" href="/contact/">Contact</a></div></div><img class="portrait about" src="/img/evgeny-maradin.webp" alt="Evgeny Maradin" width="640" height="800"></div></section>
<section class="section" style="border-top:0;padding-top:30px"><div class="container"><p class="eyebrow">Career</p><h2 style="margin-bottom:40px">Where the experience comes from.</h2>
<div class="timeline">{"".join(f"<div><time>{y}</time><div><b>{r}</b><i>{o}</i><p>{d}</p></div></div>" for y, r, o, d in TIMELINE)}</div></div></section>
<section class="section" id="recommendations"><div class="container"><div class="section-head"><div><p class="eyebrow">Recommendations</p><h2>From people I worked with.</h2></div><p><a class="textlink" href="{REC_ALL}" target="_blank" rel="noopener">All on LinkedIn ↗</a></p></div>
<div class="recs full">{"".join(rec_card(r, True) for r in RECS)}</div></div></section>
<section class="section alt"><div class="container"><div class="facts">
<div><h4>Education</h4><p>Specialist Diploma (5-year), Machinery and Equipment of Oil &amp; Gas Fields, Kuban State Technological University, 2007. Assessed by UK ENIC as comparable to a UK Bachelor (Honours) degree, RQF Level 6.</p><a class="doc" href="/docs/uk-enic-statement-of-comparability.pdf" target="_blank" rel="noopener"><img src="/img/docs/uk-enic.webp" alt="UK ENIC Statement of Comparability for Evgeny Maradin" loading="lazy" width="640" height="506"><span>UK ENIC Statement of Comparability · PDF ↗</span></a><p class="doc-note">Reference 4002501645 · verify at <a href="https://www.enic.org.uk/verification" target="_blank" rel="noopener">enic.org.uk/verification</a></p></div>
<div><h4>Tools</h4><p>Petex GAP · PIPESIM · HYSYS (model adaptation, review) · PI Vision · Power BI · SAP S/4HANA (PPM) · MS Project · AutoCAD</p></div>
<div><h4>Languages</h4><p>English: C1 Advanced (<a href="https://cert.efset.org/rrVoQC" target="_blank" rel="noopener">EF SET certificate, 2025 ↗</a>), professional working proficiency.<br>Russian: native.</p></div>
<div class="training"><h4>Training</h4><ul>{"".join(f"<li><b>{c}</b><span>{o}</span><time>{y}</time></li>" for c, o, y in TRAINING)}</ul></div>
</div></div></section>''',
     "/about/")


# ---------------- CONTACT ----------------
TOPICS = ["Job opportunity", "Advisory project", "Expert call", "FEL / Concept Select workshop", "Other"]
page("contact", "Contact", "Send a message or book a free 30-minute intro call with Evgeny Maradin.",
     f"""<section class="contact-compact"><div class="container contact-page">
<div><div class="contact-head"><h1>Let's talk.</h1><p>Send a short message or book a free 30-minute intro call. I reply within one working day.</p></div>
<form id="enquiry" class="form" novalidate>
<fieldset class="mode"><legend class="sr-only">I would like to</legend>
<label><input type="radio" name="type" value="message" checked> Send a message</label>
<label><input type="radio" name="type" value="call"> Book a free 30-min call</label></fieldset>
<div class="row"><label>Name<input name="name" required maxlength="120" autocomplete="name"></label><label>Email<input name="email" type="email" required maxlength="160" autocomplete="email"></label></div>
<div class="row"><label>Company<input name="company" maxlength="160" autocomplete="organization" placeholder="optional"></label>
<label>Topic<select name="topic">{"".join(f"<option>{t}</option>" for t in TOPICS)}</select></label></div>
<div id="call-fields" hidden><div class="row"><label>Date<input name="date" type="date"></label><label>Time <span>(your time zone: <b id="tz-label"></b>)</span><input name="time" type="time" step="1800"></label></div>
<p id="time-hint" class="hint"></p></div>
<label>Message<textarea name="message" rows="4" maxlength="4000"></textarea></label>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="button primary" type="submit">Send message</button>
<p id="form-status" class="form-status" role="status"></p>
</form>
<div id="form-done" class="form-done" hidden><p class="eyebrow">Done</p><h3></h3><p></p></div></div>
<aside class="direct"><p class="eyebrow">Or directly</p>
<a href="mailto:{EMAIL}">{EMAIL}</a>
<a class="wa" href="https://wa.me/639669813383" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg> WhatsApp: +63 966 981 3383 ↗</a>
<a href="{LI}" target="_blank" rel="noopener">LinkedIn ↗</a>
<p class="avail">Cebu, Philippines (GMT+8). Calls usually work best between 12:00 and 22:00 my time, which covers Gulf mornings and afternoons.</p></aside>
</div></section><script src="/contact.js?v={JS_V}" defer></script>""",
     "/contact/")

# ---------------- HOME ----------------
featured = [c for s_ in ("portfolio-integration", "water-injection", "yaro-yakhinskoye") for c in CASES if c["slug"] == s_]
page("", "", "Lead Project Engineer for FEL1–FEL2, Pre-FEED and brownfield development in upstream oil & gas.",
     f'''<section class="hero"><div class="container hero-grid"><div><p class="hero-name"><img class="avatar" src="/img/evgeny-maradin.webp" alt="" width="640" height="800">Evgeny Maradin</p><p class="eyebrow">Pre-FEED / FEL | Upstream Oil &amp; Gas</p><h1>Engineering decisions</h1>
<p class="lead">Lead Project Engineer for FEL1–FEL2, Pre-FEED, FEED and brownfield development, through FID to construction start. Also hands-on commissioning, operations and maintenance.</p>
<div class="roles"><span>Roles I take on</span><ul>{"".join(f"<li>{r}</li>" for r in ROLES)}</ul></div>
<p class="avail"><b>Seeking a full-time role:</b> permanent, contract or rotational · ready to relocate (Middle East, Africa, Southeast Asia, Central Asia) or work remotely · available immediately · based in the Philippines</p>
<div class="actions"><a class="button primary" href="/cases/">View cases</a><a class="button secondary" href="/docs/evgeny-maradin-cv.pdf" target="_blank" rel="noopener">Download CV (PDF)</a><a class="button secondary" href="/insights/models/oilfield-shift/">3D demo</a><a class="button secondary hide-sm" href="/advisory/">Advisory</a><a class="button secondary hide-sm" href="{LI}" target="_blank" rel="noopener">LinkedIn ↗</a></div></div>
<aside class="hero-side"><img class="portrait" src="/img/evgeny-maradin.webp" alt="Evgeny Maradin" width="640" height="800"><div class="metrics"><div><b>2</b><span>sides: operator &amp; contractor</span></div><div><b>50+</b><span>projects &amp; studies</span></div><div><b>$300M+</b><span>project scale</span></div><div><b>57%</b><span>portfolio CAPEX reduction</span></div></div></aside></div></section>
<section class="trust"><div class="container trust-row"><div><span>Both sides of the table · mostly operator</span><b>Salym Petroleum · Gazprom Neft · Rosneft</b></div><div><span>Contractors overseen</span><b>KBR (Granherne) · design institutes</b></div><div><span>Expert network</span><b>GLG</b></div></div></section>
<section class="statement"><div class="container narrow"><p>Project value is often determined long before detailed engineering starts. The critical work is making assumptions visible, integrating disciplines, testing options and creating a decision that can survive the transition into execution.</p></div></section>
<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow">Selected cases</p><h2>Project cases.</h2></div><p><a class="textlink" href="/cases/">All {NUM[len(CASES)].lower()} cases →</a></p></div>
<div class="case-grid three">{"".join(case_card(c, num=False) for c in featured)}</div></div></section>
<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow">Recommendations</p><h2>What colleagues say.</h2></div><p><a class="textlink" href="{REC_ALL}" target="_blank" rel="noopener">All on LinkedIn ↗</a></p></div>
<div class="recs">{"".join(rec_card(r) for r in RECS if r.get("x"))}</div></div></section>
<section class="section alt"><div class="container"><p class="eyebrow">Engineering scope</p><h2>What I work on.</h2><div class="expertise">
<div><b>01</b><h3>Concept Development</h3><p>FEL1–FEL2, Pre-FEED, option screening, concept selection and investment readiness.</p></div>
<div><b>02</b><h3>Brownfield Optimisation</h3><p>Re-engineering, debottlenecking, live-asset interfaces and execution constraints.</p></div>
<div><b>03</b><h3>Integrated Development</h3><p>Production, subsurface, facilities and operations aligned around one development logic.</p></div>
<div><b>04</b><h3>Economics &amp; Risk</h3><p>CAPEX optimisation, technical uncertainty, execution risk and decision scenarios.</p></div>
<div><b>05</b><h3>Study Leadership</h3><p>Multidisciplinary teams, contractor interfaces, governance and gate-ready deliverables.</p></div>
<div><b>06</b><h3>Digital Decision Support</h3><p>Digital Oilfield experience and interactive models that make constraints visible.</p></div></div></div></section>
<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow">Selected insights</p><h2>Reading the region as an early-phase engineer.</h2></div><p><a class="textlink" href="/insights/">All insights and models →</a></p></div>{art_grid(HOME_INSIGHTS)}</div></section>''',
     "/")

# ---------------- 404 ----------------
with open(os.path.join(OUT, "404.html"), "w", encoding="utf-8") as f:
    f.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Evgeny Maradin</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap"><link rel="stylesheet" href="/style.css?v=' + CSS_V + '"></head><body><section class="hero"><div class="container"><p class="eyebrow">404</p><h1 class="page">This page does not exist.</h1><div class="actions"><a class="button primary" href="/">Home</a><a class="button secondary" href="/cases/">Cases</a></div></div></section></body></html>')

print("built")

# ---------------- related-reading placeholders in case pages ----------------
import re as _re, glob as _glob
for _f in _glob.glob(os.path.join(OUT, "cases", "*", "index.html")):
    _h = open(_f, encoding="utf-8").read()
    _h2 = _re.sub(r"@@RELATED:([a-z0-9-]+)@@", lambda m: related(m.group(1)), _h)
    if _h2 != _h: open(_f, "w", encoding="utf-8").write(_h2)

# ---------------- sitemap / robots ----------------
# hand-maintained interactive models that live next to their article (/insights/<key>/model/)
import glob as _glob
for _m in sorted(_glob.glob(os.path.join(OUT, "insights", "*", "model", "index.html"))):
    _u = f"{SITE}/" + os.path.relpath(os.path.dirname(_m), OUT).replace(os.sep, "/") + "/"
    if _u not in PAGES: PAGES.append(_u)
import hashlib, json, datetime
LASTMOD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lastmod.json")
try:
    lm = json.load(open(LASTMOD, encoding="utf-8"))
except FileNotFoundError:
    lm = {}
today = datetime.date.today().isoformat()
for u in PAGES:
    rel = u[len(SITE) + 1:]
    h = hashlib.sha1(open(os.path.join(OUT, rel, "index.html"), "rb").read()).hexdigest()
    if lm.get(u, {}).get("sha1") != h:
        lm[u] = {"sha1": h, "date": today}
json.dump({u: lm[u] for u in sorted(PAGES)}, open(LASTMOD, "w", encoding="utf-8"), indent=1)
with open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
            + "".join(f"<url><loc>{u}</loc><lastmod>{lm[u]['date']}</lastmod>"
                      + (f"<image:image><image:loc>{ART_IMG[u]}</image:loc></image:image>" if u in ART_IMG else "")
                      + "</url>\n" for u in sorted(PAGES)) + "</urlset>\n")
with open(os.path.join(OUT, "robots.txt"), "w", encoding="utf-8") as f:
    f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
