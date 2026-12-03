#!/usr/bin/env python3
"""Build the txasc.com (Webflow) version of Site Screen from the standalone page.

Outputs, next to this file:
  screen-embed.css  screen.css with every rule scoped under #asc-screen, plus print rules for the site page
  fragment.html     the markup that goes in the Webflow HtmlEmbed on /site-screen
  head.html, foot.html  the stylesheet and script tags for the page head and footer code

Usage: python3 screen/embed/build.py <commit-sha>
The ref is the commit SHA jsDelivr serves the files from (tags cannot be pushed from the build session).
The committed fragment.html is built with the placeholder ref "REF".

The fragment does NOT carry the request form. The /site-screen page itself must hold a native Webflow Form
(Designer element, not an embed) whose form name is "Site Screen request", with Webflow's success and error
blocks left in place. Packet requests post through it. Without it, on txasc.com every request fails visibly
(the visitor is told to email or call) and the console logs an error on page load; nothing is lost silently.
"""
import re, sys, pathlib

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE.parent
SCOPE = "#asc-screen"


def split_top(sel):
    """Split a selector list on commas that are not inside parentheses."""
    out, depth, cur = [], 0, ""
    for ch in sel:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur.strip()); cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur.strip())
    return out


def scope_one(s):
    if s in (":root", "html", "body"):
        return SCOPE
    if s == "*":
        return f"{SCOPE},{SCOPE} *"
    m = re.match(r"^(html|body)([.:\[][^\s>+~]*)?(.*)$", s)
    if m and (m.group(1) == "html" or m.group(2) or m.group(3)):
        tag, comp, rest = m.group(1), m.group(2) or "", m.group(3).strip()
        if tag == "html":
            return f"{SCOPE}{comp}{(' ' + rest) if rest else ''}"
        if not rest:
            return f"body{comp}"  # body-level rule (e.g. the test-mode badge) stays on body
        return f"body{comp} {SCOPE} {rest}"
    return f"{SCOPE} {s}"


def scope_css(css):
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith("/*", i):
            j = css.index("*/", i) + 2; out.append(css[i:j]); i = j; continue
        if css[i].isspace():
            out.append(css[i]); i += 1; continue
        j = css.index("{", i)
        head = css[i:j].strip()
        # find matching brace
        depth, k = 0, j
        while True:
            if css[k] == "{": depth += 1
            elif css[k] == "}":
                depth -= 1
                if depth == 0: break
            k += 1
        body = css[j + 1:k]
        if head.startswith("@media") or head.startswith("@supports"):
            out.append(head + "{" + scope_css(body) + "}")
        elif head.startswith("@"):
            out.append(head + "{" + body + "}")
        else:
            out.append(",".join(scope_one(s) for s in split_top(head)) + "{" + body + "}")
        i = k + 1
    return "".join(out)


# txasc.com runs the site-wide Field Notes theme, which forces fonts, colors and button shapes on bare
# h1-h3, inputs and submit buttons with !important. The tool keeps the theme on (so the site header and
# footer render as on every other page) and raises its own declarations for those properties to !important.
SHIELD_PROPS = {"font","font-family","font-size","font-weight","font-stretch","letter-spacing","text-transform",
                "color","background","background-color","border","border-color","border-radius","transition","box-shadow","outline-color"}
SHIELD_SEL = re.compile(r"(^|[\s>+~(,])(h[1-4]|input|textarea|select|button)\b|\.btn\b")


SHIELD_ALL = re.compile(r"eyebrow|kicker")  # the theme restyles any [class*=eyebrow]/[class*=kicker] wholesale


def shield_body(body, every=False):
    out = []
    for decl in body.split(";"):
        if ":" in decl and "!important" not in decl:
            prop = decl.split(":", 1)[0].strip().lower()
            if every or prop in SHIELD_PROPS:
                decl = decl.rstrip() + "!important"
        out.append(decl)
    return ";".join(out)


def shield_css(css):
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith("/*", i):
            j = css.index("*/", i) + 2; out.append(css[i:j]); i = j; continue
        if css[i].isspace():
            out.append(css[i]); i += 1; continue
        j = css.index("{", i)
        head = css[i:j].strip()
        depth, k = 0, j
        while True:
            if css[k] == "{": depth += 1
            elif css[k] == "}":
                depth -= 1
                if depth == 0: break
            k += 1
        body = css[j + 1:k]
        if head.startswith("@media") or head.startswith("@supports"):
            out.append(head + "{" + shield_css(body) + "}")
        elif head.startswith("@"):
            out.append(head + "{" + body + "}")
        else:
            out.append(head + "{" + (shield_body(body, bool(SHIELD_ALL.search(head))) if (SHIELD_SEL.search(head) or SHIELD_ALL.search(head)) else body) + "}")
        i = k + 1
    return "".join(out)


SHIELD_BASE = f"{SCOPE} :is(h1,h2,h3,h4){{color:inherit!important;text-wrap:wrap}}\n{SCOPE} :is(p,li){{text-wrap:wrap}}\n{SCOPE} button[type=submit]{{letter-spacing:normal!important}}\n"


PRINT_OLD = re.compile(r"/\* Printing: the public preview doesn't print\..*?\n@media print\{.*?\n\}\n", re.S)

SITE_EXTRA = f"""
/* txasc.com: fonts from the site, and Webflow base styles kept out of the tool */
{SCOPE}{{--hd:"Source Serif 4",Georgia,serif;--bd:"ASC Inter","Inter",system-ui,sans-serif;font:16px/1.55 var(--bd);color:var(--char);background:var(--ink)}}
{SCOPE} label{{margin-bottom:0;font-weight:inherit}}
{SCOPE} ul,{SCOPE} ol{{margin-bottom:0}}
{SCOPE} img{{vertical-align:baseline}}
.w-form:has(>form[data-name="Site Screen request"]),.asc-screen-wf{{display:none!important}}
html{{scroll-padding-top:90px}}
/* the site header is not over the hero here; screen.js measures it into --hdr-h / --hdr-over */
{SCOPE} .hero{{padding-top:var(--hdr-over,0px)}}
{SCOPE}{{--hdr-h:70px}}
/* Printing on the site page: locked = a short note, unlocked = the packet only */
@media print{{
  body *:not(:has({SCOPE})):not({SCOPE}):not({SCOPE} *){{display:none!important}}
  body,body *:has({SCOPE}){{background:#fff!important;padding:0!important;margin:0!important;box-shadow:none!important;min-height:0!important}}
  body:not(.staff):not(.unlocked) {SCOPE}>*:not(.noprint){{display:none!important}}
  body:not(.staff):not(.unlocked) {SCOPE}{{background:#fff}}
  body:not(.staff):not(.unlocked) {SCOPE} .noprint{{display:block;padding:1in;font:14pt/1.5 var(--bd);color:#111}}
  body:not(.staff):not(.unlocked) {SCOPE} .noprint img{{width:80px;height:auto;margin-bottom:20px}}
  body:is(.staff,.unlocked) {SCOPE}{{background:#fff}}
  @page{{size:17in 11in;margin:.3in}}
  body:is(.staff,.unlocked) {SCOPE} :is(.hero,.explain,.shortlist,.kept,.res-actions,.viewbar,.layers,.panel,.insights,.wf-strip-wrap,.toast,.model-wrap,.packet-form,.pk-list,.packet-copy>p,.packet-copy>h2,.packet-copy>.kicker,.sheet-note,.cursor-hud,.lock-veil,.noprint){{display:none!important}}
  body:is(.staff,.unlocked) {SCOPE} .results{{padding:0;background:#fff}}
  body:is(.staff,.unlocked) {SCOPE} .results::before{{display:none}}
  body:is(.staff,.unlocked) {SCOPE} .res-head{{display:none}}
  body:is(.staff,.unlocked) {SCOPE} .res-grid{{display:block}}
  body:is(.staff,.unlocked) {SCOPE} .sheet-wrap{{box-shadow:none;border-radius:0;break-after:page}}
  body:is(.staff,.unlocked) {SCOPE} #sheet{{width:100%;height:auto;max-height:10.3in}}
  body:is(.staff,.unlocked) {SCOPE} .packet{{background:#fff;padding:0;margin:0;border:0}}
  body:is(.staff,.unlocked) {SCOPE} .packet-grid{{display:block}}
  body:is(.staff,.unlocked) {SCOPE} .brief.locked .brief-in{{max-height:none}}
  body:is(.staff,.unlocked) {SCOPE} .ctable{{font-size:9.5pt}}
  body:is(.staff,.unlocked) {SCOPE} .b-card,body:is(.staff,.unlocked) {SCOPE} .ctable tr{{break-inside:avoid}}
}}
@media screen{{{SCOPE} .noprint{{display:none}}}}
"""


def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else "REF"
    base = f"https://cdn.jsdelivr.net/gh/TXASC/ASC-Research@{tag}/screen/"
    css = (SRC / "screen.css").read_text()
    css, nsub = PRINT_OLD.subn("", css)
    assert nsub == 1, "print block not found"
    (HERE / "screen-embed.css").write_text("/* Generated by screen/embed/build.py from screen.css. Do not edit by hand. */\n" + SHIELD_BASE + shield_css(scope_css(css)) + SITE_EXTRA)

    html = (SRC / "index.html").read_text()
    main_ = re.search(r"<main>\n(.*?)\n</main>", html, re.S).group(1)
    tail = re.search(r'(<div class="noprint".*?<div class="toast"[^>]*></div>)', html, re.S).group(1)
    frag = main_ + "\n" + tail
    frag = re.sub(r'(src|href|poster)="img/', lambda m: f'{m.group(1)}="{base}img/', frag)
    frag = frag.replace('href="https://www.txasc.com/contact#quote"', 'href="/contact#quote"')
    frag = re.sub(r"\n\s*\n", "\n", frag)
    head = (
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400..700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Condensed:wght@400;600;700&display=swap">\n'
        f'<link rel="stylesheet" href="{base}embed/screen-embed.css">\n'
    )
    foot = f'<script src="{base}screen.js"></script>\n'
    out = f'<div id="asc-screen">\n{frag}\n</div>\n'
    # Webflow: page head code = head.html, HtmlEmbed = fragment.html, page footer code = foot.html
    (HERE / "head.html").write_text(head)
    (HERE / "foot.html").write_text(foot)
    (HERE / "fragment.html").write_text(out)
    print("css", len((HERE / "screen-embed.css").read_text()), "fragment", len(out))


if __name__ == "__main__":
    main()
