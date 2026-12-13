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

`screen_run`, `findings_view`, `more_open`, `dirt_to_grade`, `card_open`, `card_print`, `watch_open`, `watch_sent`, `list_add`, `packet_request`, `quote_click`, `quote_open` (with `from`), `quote_step`, `quote_sent` (with `need` and `from`). Requests carry `mode` (packet, quote, watch), `source.came_from` and the findings shown.

## Testing

`?dry=1` or a name starting with TEST sends nothing. Spam trap: every lead form has a hidden `hp_extra` field; if it comes back filled, or the request is sent within 4 seconds of the page opening, the page shows success, sends nothing and logs a `spam_trap` event. Bots that post straight to Webflow skip the page entirely, so Webflow's own spam filter still matters. Off txasc.com nothing is sent at all. Samples (`?loc=sample:ind`, `sample:retail`, `sample:dc`) need no network.
