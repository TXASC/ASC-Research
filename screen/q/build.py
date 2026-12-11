#!/usr/bin/env python3
"""Single-question pages and county pages for Site Screen (preview, noindex).

Each page answers one question buyers search for, in plain words, from state law or the
public record named on the page, and sends the visitor into Site Screen with the question
already pointed at their site. No prices, no turnaround times, no client names, no opinions.

  python3 screen/q/build.py      writes screen/q/<slug>/index.html and screen/q/index.html

County pages carry only what is true in every Texas county. Before any page is indexed,
add local facts (the county's own floodplain office, platting rules) that ASC has checked."""
import html, pathlib
HERE = pathlib.Path(__file__).parent
SCREEN = "../../"            # screen/ from screen/q/<slug>/
TOOLS = "../../../tools/"    # tools/ from screen/q/<slug>/

QUESTIONS = [
  dict(slug="does-my-texas-county-have-zoning", q="Does my Texas county have zoning?",
    a="Almost never. Texas counties have no general zoning power. Outside city limits, the county regulates subdivision platting, floodplain development and septic systems, and a nearby city may apply its platting rules in its extraterritorial jurisdiction (ETJ). Deed restrictions can still limit use, and they live in the county clerk's records.",
    src=[("Local Government Code ch. 232 (county platting)","https://statutes.capitol.texas.gov/Docs/LG/htm/LG.232.htm"),("Local Government Code ch. 42 (ETJ)","https://statutes.capitol.texas.gov/Docs/LG/htm/LG.42.htm")],
    check="Who governs this land", cta=("Platting or ETJ release survey","plat")),
  dict(slug="is-my-land-in-a-texas-etj", q="Is my land in a city's ETJ?",
    a="Texas cities hold an extraterritorial jurisdiction from half a mile to five miles past their limits, depending on population. Inside it, the city's platting rules can apply even though there is no city zoning. Owners can petition to leave an ETJ; the petition needs a map and a description of the land (lot and block if platted, otherwise metes and bounds). The city's own ETJ map is the record that settles it.",
    src=[("Local Government Code ch. 42","https://statutes.capitol.texas.gov/Docs/LG/htm/LG.42.htm")],
    check="Who governs this land", cta=("ETJ release survey","plat")),
  dict(slug="is-my-texas-land-in-a-floodplain", q="Is my Texas land in a floodplain?",
    a="Start with the FEMA flood map, then look past it. The FEMA line is the 1% annual-chance flood as of the map's effective date, and parts of Texas were never studied. Many cities and counties now regulate to newer rainfall data (NOAA Atlas 14) and their own drainage studies, and pending FEMA maps can move the line. An elevation certificate sets ground and floor elevations.",
    src=[("FEMA Flood Map Service Center","https://msc.fema.gov/portal/search"),("FEMA flood map changes viewer","https://msc.fema.gov/fmcv")],
    check="Flood, beyond the FEMA line", cta=("Elevation certificate","elevation")),
  dict(slug="who-provides-water-and-sewer-to-my-texas-land", q="Who provides water and sewer to my land?",
    a="The Public Utility Commission maps which provider holds the right to serve each area (a CCN). A certificated area doesn't mean a line or capacity is there; the provider's will-serve letter answers that. Where no sewer provider is mapped, plan on a septic system, which the county or its authorized agent permits. Wells answer to the local groundwater conservation district.",
    src=[("PUC water and sewer CCN maps","https://www.puc.texas.gov/industry/water/utilities/map.aspx"),("TCEQ on-site sewage facilities","https://www.tceq.texas.gov/permitting/ossf"),("TWDB groundwater conservation districts","https://www.twdb.texas.gov/groundwater/conservation_districts/index.asp")],
    check="Water, sewer and septic", cta=("Survey for a utility easement","boundary")),
  dict(slug="how-much-dirt-to-level-my-texas-lot", q="How much dirt will it take to level my lot?",
    a="Public lidar gives a rough answer for most of Texas: bring the tract to one best-fit plane and count what moves from high spots to low spots. Site Screen shows that range and the truck loads, labeled as an estimate. A pad, drainage and a grading plan change the number, and a topographic survey sets the ground it starts from.",
    src=[("USGS 3D Elevation Program","https://www.usgs.gov/3d-elevation-program")],
    check="Dirt: rough cut and fill", cta=("Topographic survey","topo")),
  dict(slug="what-is-ag-rollback-tax-in-texas", q="What happens to ag valuation when land is developed?",
    a="When land under agricultural valuation changes to another use, a rollback tax comes due: the difference between ag and market taxes for the prior three years, plus interest. The county appraisal district's record shows whether a tract is ag-valued.",
    src=[("Tax Code section 23.55","https://statutes.capitol.texas.gov/Docs/TX/htm/TX.23.htm#23.55")],
    check="Access, owner and tax status", cta=("Boundary survey","boundary")),
]
COUNTIES = ["Dallas","Tarrant","Collin","Denton","Ellis","Kaufman","Rockwall","Johnson","Parker","Hunt","Grayson","Travis","Williamson","Hays","Bexar","Harris","Fort Bend","Montgomery"]

def page(title, desc, crumb, body):
    e = html.escape
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>{e(title)} | Adams Surveying Company</title>
<meta name="description" content="{e(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{TOOLS}css/tools.css">
<style>.qa{{max-width:760px;padding:56px 0 24px}}.qa h1{{font-size:clamp(34px,4vw,52px)}}.qa .ans{{font-size:19px;line-height:1.6}}.qa ul{{color:var(--muted)}}.qa .go{{display:flex;gap:12px;flex-wrap:wrap;margin:26px 0}}.qlist li{{margin:8px 0}}</style>
</head>
<body>
<main>
<div class="wrap qa">
  <p class="crumbs"><a href="{TOOLS}">Free tools</a> / <a href="{SCREEN}">Site Screen</a> / {e(crumb)}</p>
{body}
</div>
<div class="wrap"><div class="close">
  <div><h2>Every screen ends at a survey you can build on.</h2><p>The screen reads the public record. A survey locates the lines on the ground, shows the easements of record and maps the ground your plans start from.</p></div>
  <div class="acts"><a class="btn btn-red" href="https://www.txasc.com/contact#quote">Request a survey quote</a><a class="btn btn-line" href="tel:+14693170250">Call (469) 317-0250</a></div>
</div></div>
</main>
</body>
</html>
"""

def q_page(d):
    e = html.escape
    src = "".join(f'<li><a href="{e(u)}" target="_blank" rel="noopener">{e(t)}</a></li>' for t, u in d["src"])
    body = f"""  <h1>{e(d['q'])}</h1>
  <p class="ans">{e(d['a'])}</p>
  <p>Site Screen answers this for one tract, free, with no login: enter the address and open <b>{e(d['check'])}</b> under Site checks.</p>
  <div class="go"><a class="btn btn-red" href="{SCREEN}?preview=1">Screen a Texas site</a><a class="btn btn-line" href="https://www.txasc.com/contact#quote">{e(d['cta'][0])} quote</a></div>
  <h3>Where this comes from</h3><ul>{src}</ul>"""
    return page(d["q"], d["a"][:155], d["q"], body)

def county_page(c):
    e = html.escape
    slug = c.lower().replace(" ", "-") + "-county"
    items = "".join(f'<li><a href="../{d["slug"]}/">{e(d["q"])}</a></li>' for d in QUESTIONS)
    body = f"""  <h1>Screen land in {e(c)} County</h1>
  <p class="ans">Enter an address, a pin or a map link anywhere in {e(c)} County. Site Screen reads the county appraisal parcel, the FEMA flood map, wetlands, streams, soils, public lidar, roads and city limits, and answers the first questions buyers ask, each with its source and date.</p>
  <div class="go"><a class="btn btn-red" href="{SCREEN}?preview=1">Screen a site in {e(c)} County</a></div>
  <h3>Questions people ask first</h3><ul class="qlist">{items}</ul>"""
    return slug, page(f"Site Screen for {c} County land", f"Free public-record screen for land in {c} County, Texas.", f"{c} County", body)

def main():
    for d in QUESTIONS:
        p = HERE / d["slug"]; p.mkdir(exist_ok=True); (p / "index.html").write_text(q_page(d))
    links = []
    for c in COUNTIES:
        slug, h = county_page(c); p = HERE / slug; p.mkdir(exist_ok=True); (p / "index.html").write_text(h); links.append((slug, c + " County"))
    e = html.escape
    idx = "".join(f'<li><a href="{d["slug"]}/">{e(d["q"])}</a></li>' for d in QUESTIONS)
    cty = "".join(f'<li><a href="{s}/">{e(n)}</a></li>' for s, n in links)
    body = f"<h1>Site questions, answered</h1><p class='ans'>One question per page, from state law and public records, each one leading into a free Site Screen.</p><h3>Questions</h3><ul class='qlist'>{idx}</ul><h3>Counties</h3><ul class='qlist'>{cty}</ul>"
    out = page("Site questions, answered", "Plain answers to the first questions about Texas land.", "Questions", body).replace('href="../../', 'href="../').replace('"../../../tools/', '"../../tools/')
    (HERE / "index.html").write_text(out)
    print(len(QUESTIONS), "questions,", len(COUNTIES), "counties")

if __name__ == "__main__":
    main()
