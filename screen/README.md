# Site Screen

The free public-record screen for Texas land, live at txasc.com/site-screen. Static files; every lookup goes from the visitor's browser to the public agency that keeps the record.

| File | What it is |
|---|---|
| `index.html` | The page (GitHub preview). On github.io it redirects to txasc.com unless the URL has `?staff=1` or `?preview=1`. |
| `screen.js` | Parcel match, layers, sheet, terrain model, brief, packet PDF, the 4-step quote and tracking. |
| `checks.js` | Site checks: flood beyond the FEMA line, water/sewer/septic, who governs the land (city, ETJ, county, plat), access/owner/ag status, oil and gas, the dirt estimate, the due diligence checklist, the "Site screened" card and the watch preview. Loaded before `screen.js`. |
| `screen.css` | Styles. The "Field Notes theme" block at the end matches the /tools/ pages. |
| `embed/build.py` | Builds the Webflow embed (`fragment.html`, `head.html`, `foot.html`, `screen-embed.css`) for a pinned commit. |
| `q/build.py` | Single-question and county pages (noindex preview). |
| `TERMS-DRAFT.md` | Terms of use draft for attorney review. Not linked anywhere yet. |

## Rules every answer keeps

Each line is either a public record, named with its source and the date it was read, or an estimate, labeled as one. Nothing is a professional opinion: no boundary, flood determination, zoning conformance, environmental conclusion, utility capacity or design. Public copy: Texas-wide, no prices, no turnaround times, no equipment brands, no client names, never "buildable".

## Page order

Answer (the insight cards) → Site checks (four questions, dirt, checklist, card, watch) → More (sheet, terrain model, record panel, layer-by-layer brief) → packet PDF (name and email) → 4-step quote → one closing survey call to action.

## Funnel events (gtag)

`screen_run`, `findings_view`, `more_open`, `dirt_to_grade`, `card_open`, `card_print`, `watch_open`, `watch_sent`, `list_add`, `packet_request`, `quote_click`, `quote_open` (with `from`), `quote_step`, `quote_sent` (with `need` and `from`), `hero_walk` (with `item`), `since_view` (with `changes`), `since_keep`. Requests carry `mode` (packet, quote, watch), `source.came_from` and the findings shown.

## Hero and return visits

The hero is a stepped layout: the title and search sit in a center column that steps down, and the two stepped shapes on either side are the displays. The record plates sit on each step. Left stair: a walkthrough of four records (boundary, FEMA flood, topo, soils), each filling the whole shape with its own image, clip or soil strata and 3D soil block, stepped through by a vertical list that auto-advances and pauses on hover or focus. Right stair: the demo video (`#heroDemo`) across the full width of the lower stair, uncropped where it matters, melting into a live blur of its own frames (`#demoFill`, a 64x36 canvas) that fills the steps above. Poster only for reduced motion or data saver. A returning visitor with saved sites sees a "Welcome back" pill and a "Your sites" entry in the list with one-tap re-screens. Re-screening a saved site shows what the public record says now next to the saved answers. Only layers read both times are compared, so a lookup that failed never reads as a change. Everything stays in the browser.

## Testing

`?dry=1` or a name starting with TEST sends nothing. Off txasc.com nothing is sent at all. Samples (`?loc=sample:ind`, `sample:retail`, `sample:dc`) need no network.
