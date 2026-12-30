#!/usr/bin/env python3
"""Build the txasc.com (Webflow) version of the lot map Site Screen from screen/lot-map.html.

Usage: python3 screen/embed/build_lot.py <commit-sha>

Outputs, next to this file:
  lot-embed.css      every stylesheet lot-map.html links, scoped under #asc-screen, in one file
  lot-fragment.html  the markup for the Webflow HtmlEmbed on /site-screen
  lot-head.html, lot-foot.html  the page's head and footer code

The committed .html files carry the placeholder ref "REF". jsDelivr serves the real ones from a pinned commit.

How the styles live beside the site's own theme:
  * lot-map.html styles <html> and <body>. On the site those rules move to #asc-screen, still switched by the same
    classes on <body> (PAGE below), so the scripts run unchanged.
  * The site theme forces fonts, colors, borders and shadows with !important at very high specificity. A rule in a
    cascade layer wins over that when both are !important, so the declarations the theme fights (SHIELD) go in a layer
    as !important, and the ones already !important go in an earlier, stronger layer.
"""
import re, sys, pathlib
from build import split_top

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE.parent
ID = "#asc-screen"
PAGE = "lot-map-page lot-browse lot-report stage-open ph-drag unlocked staff has-results owners-open free-sheet rp-on dry run-on ex-shown leaflet-dragging leaflet-touch-drag".split()
SHIELD = re.compile(r"^(background|border|color$|font|line-height$|letter-spacing$|text-|outline|box-shadow$|transition|-webkit-text-fill-color$|list-style)")
PAGE_ONLY = re.compile(r"^(html|body)\b|^:root\b")


def lead(sel):
    """The first compound selector and what follows it."""
    depth = 0
    for i, ch in enumerate(sel):
        if ch in "([": depth += 1
        elif ch in ")]": depth -= 1
        elif depth == 0 and ch in " >+~":
            return sel[:i], sel[i:]
    return sel, ""


def on_page(comp):
    if PAGE_ONLY.match(comp): return True
    bare = re.sub(r":(not|has)\([^)]*\)", "", comp)
    return any(re.search(r"\.%s(?![\w-])" % c, bare) for c in PAGE)


def scope(sel):
    """`body.lot-browse main` -> `body.lot-browse #asc-screen main`; `.lot-hero` -> `#asc-screen .lot-hero`."""
    page, rest = [], sel.strip()
    while rest:
        comp, after = lead(rest)
        if not on_page(comp): break
        page.append(comp)
        rest = after
        if not re.match(r"\s+[^\s>+~]", after): break
        rest = after.strip()
    if not page: return f"{ID} {rest}"
    pseudo = re.search(r"::(after|before)$", page[-1])
    if pseudo and not rest.strip(): return " ".join(page)       # the test-mode badge stays on <body>
    page = [p for p in page if p not in ("html", "body", ":root")]
    rest = rest.strip()
    joined = (" ".join(page) + " " if page else "") + ID
    if not rest: return joined
    return joined + (rest if rest[0] in ">+~" else " " + rest)


def blocks(css):
    """Top-level (head, body) pairs, comments dropped."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    i, n = 0, len(css)
    while True:
        j = css.find("{", i)
        if j < 0:
            assert not css[i:].strip(), css[i:i + 80]
            return
        depth, k = 0, j
        while True:
            if css[k] == "{": depth += 1
            elif css[k] == "}":
                depth -= 1
                if depth == 0: break
            k += 1
        yield css[i:j].strip(), css[j + 1:k]
        i = k + 1


def decls(body):
    out, depth, cur, quote = [], 0, "", ""
    for ch in body:
        if quote:
            if ch == quote: quote = ""
        elif ch in "\"'": quote = ch
        elif ch == "(": depth += 1
        elif ch == ")": depth -= 1
        if ch == ";" and not depth and not quote:
            out.append(cur); cur = ""
        else: cur += ch
    out.append(cur)
    return [re.sub(r"\s+", " ", d).strip() for d in out if d.strip()]


# <html>/<body> layout rules that SITE below replaces, keyed by their selector
DROP = {"html.lot-browse,html.lot-browse body", "body.lot-browse", "html,html.lot-browse", "html", "body.lot-report"}
dropped = set()


used, starts = set(), set()


def learn(html):
    """Every name in the page and its scripts, and the fixed start of names the scripts put together."""
    texts = [html] + [(SRC / u.split("?")[0]).read_text() for u in re.findall(r'<script[^>]*src="([^"]+)"', html)]
    for t in texts:
        used.update(re.findall(r"[\w-]+", t))
        starts.update(re.findall(r"([A-Za-z][\w-]*)(?:\$\{|[\"'`]\s*\+)", t))


def alive(sel):
    """False when a selector needs a class or id that nothing on the page ever carries (the old page's hero, mostly)."""
    bare = re.sub(r":(?:is|not|where|has)\((?:[^()]|\([^()]*\))*\)", "", sel)
    for n in re.findall(r"[.#]([A-Za-z_][\w-]*)", bare):
        if n in used or n.startswith("leaflet-") or any(len(x) > 1 and n.startswith(x) for x in starts): continue
        return False
    return True


def convert(css):
    out = []
    for head, body in blocks(css):
        if head.startswith(("@media", "@supports")):
            inner = convert(body)
            if inner: out.append(f"{head}{{{inner}}}")
        elif head.startswith("@"):
            assert head.startswith(("@keyframes", "@font-face", "@page", "@property")), head
            out.append(f"{head}{{{re.sub(r'\s+', ' ', body).strip()}}}")
        else:
            key = ",".join(split_top(head))
            if key in DROP:
                dropped.add(key); continue
            sel = ",".join(dict.fromkeys(scope(s) for s in split_top(head) if alive(s)))
            if not sel: continue
            strong, shield, plain = [], [], []
            for d in decls(body):
                prop = d.split(":", 1)[0].strip().lower()
                if "!important" in d: strong.append(d)
                elif SHIELD.match(prop) and not prop.startswith("--"): shield.append(d + "!important")
                else: plain.append(d)
            if strong: out.append(f"@layer asc-strong{{{sel}{{{';'.join(strong)}}}}}")
            if shield: out.append(f"@layer asc-shield{{{sel}{{{';'.join(shield)}}}}}")
            if plain: out.append(f"{sel}{{{';'.join(plain)}}}")
    return "\n".join(out)


PHONE = "(max-width:760px),(max-width:1000px) and (max-height:520px)"
# What <html> and <body> do on the standalone page, done here by #asc-screen between the site's header and footer.
# --site-h is the site header's height, kept current by lot-site.js.
SITE = f"""
html{{--site-h:87px}}
html.lot-browse,html.lot-browse body{{overflow:hidden;overscroll-behavior:none}}
{ID}{{display:block;position:relative}}
.w-form:has(>form[data-name="Site Screen request"]){{display:none!important}}
@media screen{{
{ID} .noprint{{display:none}}
body.lot-browse {ID}{{position:fixed;inset:var(--site-h) 0 0;display:flex;flex-direction:column;min-width:0;overflow:hidden}}
body.lot-browse .v2-footer{{display:none}}
body.lot-browse {ID} .lot-credit{{display:none}}
{ID} .lot-credit{{padding-block:18px;font-size:12px;color:#b3a28a}}
body:not(.lot-browse) {ID}{{padding-top:var(--site-h)}}
html{{scroll-padding-top:calc(var(--site-h) + 12px)}}
body.stage-open .v2-header{{visibility:hidden}}
}}
@media screen and (max-width:760px),screen and (max-width:1000px) and (max-height:520px){{
body.lot-map-page .v2-header{{display:none}}
body.lot-browse {ID}{{display:block;inset:0}}
html{{scroll-padding:calc(env(safe-area-inset-top,0px) + 64px) 0 90px}}
body:not(.lot-browse) {ID}{{padding:calc(env(safe-area-inset-top,0px) + 56px) 0 0}}
body.lot-report .v2-footer{{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 66px)}}
}}
@media print{{
body>:not(:has({ID})),.v2-header,.v2-footer{{display:none!important}}
@layer asc-strong{{html,html body,html body>:has({ID}){{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;min-height:0!important;overflow:visible!important}}}}
{ID} .lot-credit{{display:none!important}}
body:not(.staff):not(.unlocked):not(.free-sheet) {ID}>:not(.noprint){{display:none!important}}
}}
"""


# Webflow and the theme style bare tags. Inside the tool each one starts from the browser's own look, as it does on the
# standalone page. :where() keeps this weaker than every rule of ours; the layer keeps it stronger than the theme.
TAGS = "h1,h2,h3,h4,h5,h6,p,ul,ol,li,dl,dt,dd,label,button,input,select,textarea,fieldset,legend,table,th,td,a,summary,figure,figcaption,blockquote,code,pre,small,b,strong,sub,sup,hr,mark"
FORCED = "font letter-spacing text-transform text-decoration text-decoration-thickness text-decoration-color text-underline-offset color background border border-radius outline outline-offset box-shadow transition".split()
# .panel is the one class name the site also uses; [class*=eyebrow] is caught by the theme whatever the rest of the name is
RESET = f"""{ID} :where({TAGS},.panel){{all:revert}}
@layer asc-strong{{{ID} .eyebrow-dark{{display:block!important}}}}
{ID} :where(img,video,canvas){{max-width:revert;vertical-align:revert;display:revert}}
@layer asc-shield{{{ID} :where(a,button,input,select,textarea,h1,h2,h3){{{";".join(p + ":revert!important" for p in FORCED)}}}}}
"""


def styles(html):
    out = []
    for tag in re.findall(r'<link rel="(?:stylesheet|lot-later)"[^>]*>', html.split("</head>")[0]):
        href = re.search(r'href="([^"]+)"', tag).group(1)
        if href.startswith("http"): continue
        media = re.search(r'media="([^"]+)"', tag)
        path = (SRC / href.split("?")[0]).resolve()
        css = path.read_text()
        # paths are relative to screen/embed/ here
        up = "../../grade/vendor/" if "vendor" in str(path) else "../"
        css = re.sub(r"url\((['\"]?)(?!data:|https?:|#|default#)([^)'\"]+)\1\)", lambda m: f"url({up}{m.group(2)})", css)
        css = convert(css)
        out.append(f"/* {path.name} */\n" + (f"@media {media.group(1)}{{\n{css}\n}}" if media else css))
    return out


def main():
    ref = sys.argv[1] if len(sys.argv) > 1 else "REF"
    root = f"https://cdn.jsdelivr.net/gh/TXASC/ASC-Research@{ref}/"
    base = root + "screen/"
    html = (SRC / "lot-map.html").read_text()
    learn(html)

    css = ("/* Generated by screen/embed/build_lot.py from the stylesheets lot-map.html links. Do not edit by hand. */\n"
           "@layer asc-strong,asc-shield;\n" + RESET + "\n".join(styles(html)) + SITE)
    assert dropped == DROP, DROP - dropped
    (HERE / "lot-embed.css").write_text(css)

    body = html.split("<body", 1)[1].split(">", 1)[1]
    def part(start, end):
        i = body.index(start)
        return body[i:body.index(end, i) + len(end)]
    credit = re.search(r"<p>(This page assembles public data[^<]*)</p>", body).group(1)
    toast = re.search(r'<div class="toast"[^>]*></div>', body).group(0)
    frag = "\n".join([
        # before first paint, the classes lot-map.html carries on <html> and <body>
        "<script>document.documentElement.classList.add('lot-browse');document.body.classList.add('lot-map-page','lot-browse')</script>",
        f'<div id="{ID[1:]}">',
        part('<div class="lot-scrim"', "</main>"),
        f'<p class="wrap lot-credit">{credit}</p>',
        part('<div class="noprint"', "</div>"),
        toast, "</div>", ""])
    frag = re.sub(r'(src|href|poster)="img/', lambda m: f'{m.group(1)}="{base}img/', frag)
    frag = frag.replace('href="https://www.txasc.com/', 'href="/')
    frag = re.sub(r"\n\s+", "\n", frag)
    assert not re.search(r'(src|href)="(?!https?:|/|#|tel:|mailto:)', frag), "relative address left in the fragment"
    assert len(frag) < 50000, f"Webflow embeds stop at 50,000 characters; this is {len(frag)}"

    fonts = "\n".join(re.findall(r'<link href="https://fonts\.googleapis[^\n]*', html))
    pre = [t for t in re.findall(r'<link rel="preconnect"[^>]*>', html)]
    head = "\n".join([
        "<script>(function(){var v=document.querySelector('meta[name=viewport]');if(v&&!/viewport-fit/.test(v.content))v.content+=', viewport-fit=cover'})()</script>",
        '<meta name="theme-color" content="#120d09">', *pre, fonts,
        f'<link rel="stylesheet" href="{base}embed/lot-embed.css">', ""])
    # late scripts keep their type="lot-later"; lot-open.js loads them once the map is up
    srcs = [(t, s.split("?")[0]) for t, s in re.findall(r'<script( type="lot-later")? src="([^"]+)"', html)]
    foot = f'<script src="{base}embed/lot-site.js"></script>\n' + "".join(
        f'<script{t} src="{root + s[3:] if s.startswith("../") else base + s}"></script>\n' for t, s in srcs)
    (HERE / "lot-head.html").write_text(head)
    (HERE / "lot-foot.html").write_text(foot)
    (HERE / "lot-fragment.html").write_text(frag)
    print("css", len(css), "fragment", len(frag), "scripts", len(srcs))


if __name__ == "__main__":
    main()
