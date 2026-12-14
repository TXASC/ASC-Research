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

Answer (title, our read, one action row: quote, packet, share, short list) → a one-line parcel match when it's clean → the sheet stage. On desktop the sheet stays in view on the left while the insight cards, the site checks and the folded public-record panel scroll on the right, so hovering a check lights its layer where you can see it. Each check shows its headline answer; "Details and sources" opens the rest. The stage's PDF button asks for name and email right in the stage. Then the due diligence checklist (first five, "Show all"), card and watch → More (layer-by-layer brief) → packet PDF form → 4-step quote → one closing survey call to action.

Input: an address, an appraisal ID, coordinates, a plus code or a map link. Appraisal IDs ("00000101154000000", "Dallas CAD 00000101154000000", "Hays 16270", decimal tails like "286998.00000000") are looked up in a static index, because the statewide TxGIO MapServer refuses Find and Query (Web Ops round 4, Dec 13 2026). The index maps each ID to its county and a point inside the parcel; the screen then reads the parcel at that point with identify and checks the ID matches. An ID used in more than one county gets a county pick. The index (about 300 MB) is published apart from this repo at `CONFIG.idIndex`, since jsDelivr serves GitHub repos only up to 50 MB; off txasc.com, `?idindex=<url>` points a preview at another copy. Rebuild it with `tools/appraisal-index` (see its README).

## Funnel events (gtag)

`screen_run`, `findings_view`, `more_open`, `dirt_to_grade`, `card_open`, `card_print`, `watch_open`, `watch_sent`, `list_add`, `packet_request`, `quote_click`, `quote_open` (with `from`), `quote_step`, `quote_sent` (with `need` and `from`), `hero_walk` (with `item`), `hero_walk_go`, `hero_chapter`, `since_view` (with `changes`), `since_keep`, `sheet_show`, `sheet_full`, `packet_ask_open` (with `from`), `check_open` (with `item`). Requests carry `mode` (packet, quote, watch), `source.came_from` and the findings shown.

## Hero and return visits

The hero is a stepped layout: the title and search sit in a center column that steps down, and the two stepped shapes on either side are the displays. The record plates sit on each step. Left stair: a walkthrough of four records (boundary, FEMA flood, topo, soils), each filling the whole shape with its own image, clip or soil strata and 3D soil block, stepped through by a vertical list that auto-advances and pauses on hover or focus. Right stair: the demo video (`#heroDemo`) filling the whole right stair, with a clear title block over it (no blur). Poster only for reduced motion or data saver. A returning visitor with saved sites sees a "Welcome back" pill and a "Your sites" entry in the list with one-tap re-screens. Re-screening a saved site shows what the public record says now next to the saved answers. Only layers read both times are compared, so a lookup that failed never reads as a change. Everything stays in the browser.

## Testing

`?dry=1` or a name starting with TEST sends nothing. Off txasc.com nothing is sent at all. Samples (`?loc=sample:ind`, `sample:retail`, `sample:dc`) need no network.
