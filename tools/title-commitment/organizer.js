/* Title commitment organizer: pure text logic (no DOM), so it runs in the browser and in node tests.
   It sorts and lists. It never says whether an item is a problem: that stays with the title company,
   the attorney and the surveyor. */
(function (root) {
  "use strict";

  const TABLE_A = ["1|Monuments set at the corners","2|Address","3|Flood zone","4|Land area","5|Contours or spot elevations","6(a)|Zoning listed from your report","6(b)|Zoning setbacks drawn","7(a)|Building dimensions","7(b)(1)|Building footprint area","7(b)(2)|Other building areas","7(c)|Building height","8|Substantial features","9|Parking spaces","10|Party walls","11(a)|Utilities from plans you provide","11(b)|Utilities from a private locate","12|Agency requirements (such as HUD)","13|Adjoining owners","14|Distance to nearest intersecting street","15|Features from aerial imagery","16|Recent earthwork or construction","17|Right-of-way changes","18|Offsite easements","19|Professional liability insurance","20|Potential encroachments table"]
    .map(s => { const [id, name] = s.split("|"); return {id, name}; });

  // Groups, in the order they show. "shown" = what a surveyor usually locates and draws when the record gives a location.
  const GROUPS = [
    {id:"easement", label:"Easements and rights-of-way", shown:true,
      note:"A surveyor looks for these on the ground and draws them when the recorded document gives a location.",
      re:/\beasements?\b|right[\s-]*of[\s-]*way|\bR\.?O\.?W\.?\b|pipe\s*line|drainage|utilit(y|ies)|access\s+agreement|aerial\s+easement|sidewalk/i},
    {id:"plat", label:"Plat and building-line items", shown:true,
      note:"Building lines, setbacks and notes from a recorded plat. These are drawn on the survey.",
      re:/building\s*(set\s*back\s*)?lines?|set\s*backs?|as\s+(shown|set\s+forth|reflected)\s+(on|by|in)\s+(the\s+)?(plat|map)|plat\s+records/i},
    {id:"minerals", label:"Minerals and leases", shown:false,
      note:"Mineral reservations and oil, gas or other leases. A survey shows any wells, lines or pads it finds on the ground.",
      re:/\bmineral|\boil\b|\bgas\b|\broyalt|\blease\b|leasehold/i},
    {id:"restrictions", label:"Restrictions, covenants and agreements", shown:false,
      note:"Documents that usually apply to the whole property. They are listed on the survey, and any location they describe is drawn.",
      re:/restrict|covenant|declaration|conditions|agreement|ordinance|annexation|district|assessment/i},
    {id:"standard", label:"Standard items", shown:false,
      note:"Items that appear in most Texas commitments, such as taxes, parties in possession and area shortages.",
      re:/\btaxes\b|rights?\s+of\s+parties\s+in\s+possession|discrepanc|conflicts?\s+in\s+(the\s+)?boundary|shortages?\s+in\s+area|encroachments?|protrusions|overlapping|homestead|community\s+property|standby\s+fees?|liens?\b|visible\s+and\s+apparent|tidelands|riparian|lands?\s+beneath|loss\s+or\s+damage|any\s+portion|filled[\s-]in\s+lands?/i},
    {id:"other", label:"Other items", shown:false, note:"Items that did not fit the groups above.", re:/.*/}
  ];

  // Recording references, as they are written in Texas commitments.
  const REF_RES = [
    /\bVol(?:ume|\.)?\s*(\d{1,6})\s*,?\s*(?:at\s+)?P(?:a)?g(?:e|s|\.)?\s*(\d{1,6}(?:\s*-\s*\d{1,6})?)/gi,
    /\b(?:Instrument|Inst\.?|Document|Doc\.?|Clerk'?s\s+File|County\s+Clerk'?s\s+File|C\.?C\.?F\.?|CC#|File)\s*(?:No\.?|Number|#)?\s*:?\s*([A-Z]{0,4}[-\s]?\d{4,}[-\d]*)/gi,
    /\bCabinet\s+([A-Z0-9]{1,4})\s*,?\s*(?:Page|Pg\.?|Slide)\s*(\d{1,5}[A-Z]?)/gi,
    /\b(?:Plat|Map)\s+Records?[^.;]{0,40}?\bVol(?:ume|\.)?\s*(\d{1,6})/gi
  ];

  function refsIn(text) {
    const out = [], seen = new Set();
    for (const re of REF_RES) {
      re.lastIndex = 0; let m;
      while ((m = re.exec(text))) {
        const t = m[0].replace(/\s+/g, " ").trim();
        const k = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!seen.has(k)) { seen.add(k); out.push(t); }
      }
    }
    // a looser pattern can catch part of a reference another pattern already found ("plat recorded in Volume 2019")
    const vp = t => { const m = t.match(/Vol(?:ume)?\.?\s*(\d+)/i); return m ? m[1] : null; };
    return out.filter(t => !/page|pg/i.test(t) && vp(t) ? !out.some(o => o !== t && /page|pg/i.test(o) && vp(o) === vp(t)) : true);
  }

  // Texas commitments open Schedule B with printed boilerplate (taxes, parties in possession, area shortages,
  // unrecorded easements). Those read as standard even when they mention easements or liens in passing.
  const BOILER = /\btaxes\b|rights?\s+of\s+parties\s+in\s+possession|discrepanc|shortages?\s+in\s+area|homestead|community\s+property|standby\s+fees?|tidelands|riparian|lands?\s+beneath|filled[\s-]in\s+lands?|not\s+(?:of\s+)?record|unrecorded|visible\s+and\s+apparent|documents\s+creating\s+your\s+interest/i;
  function groupOf(text) {
    if (BOILER.test(text)) return "standard";
    for (const g of GROUPS) if (g.id !== "standard" && g.re.test(text)) return g.id;
    return "other";
  }

  // Rebuild reading lines from pdf.js text items: [{str, x, y, page}]
  function linesFromItems(items) {
    const byKey = new Map();
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      const key = it.page + ":" + Math.round(it.y / 3);
      if (!byKey.has(key)) byKey.set(key, {page: it.page, y: it.y, parts: []});
      byKey.get(key).parts.push(it);
    }
    return [...byKey.values()]
      .sort((a, b) => a.page - b.page || b.y - a.y)
      .map(l => l.parts.sort((a, b) => a.x - b.x).map(p => p.str).join(" ").replace(/\s+/g, " ").trim());
  }

  function section(text, startRe, endRe) {
    const s = text.search(startRe); if (s < 0) return null;
    const rest = text.slice(s);
    const e = rest.slice(20).search(endRe);
    return e < 0 ? rest : rest.slice(0, e + 20);
  }

  // Split Schedule B into numbered and lettered items.
  function itemsOf(scheduleB) {
    const lines = scheduleB.split(/\n/);
    const items = []; let cur = null, parent = null;
    const start = /^\s*(\d{1,2}[.)]|[a-z]{1,2}[.)]|\([a-z]{1,2}\)|\(\d{1,2}\))\s+(?=[A-Z0-9"(])/;
    for (const raw of lines) {
      const line = raw.trim(); if (!line) continue;
      if (/^SCHEDULE\s+B\b/i.test(line) || /^(EXCEPTIONS\s+FROM\s+COVERAGE|Page\s+\d+\s+of\s+\d+|GF\s*No)/i.test(line)) continue;
      const m = line.match(start);
      if (m) {
        const num = m[1].replace(/[().]/g, "");
        const isLetter = /^[a-z]+$/.test(num);
        if (!isLetter) parent = num;
        cur = {num: isLetter && parent ? parent + "(" + num + ")" : num, text: line.slice(m[0].length)};
        items.push(cur);
      } else if (cur) cur.text += " " + line;
    }
    return items.filter(i => i.text.length > 12 && !/^the\s+following\s+matters\b[^.]{0,160}:?\s*$/i.test(i.text.trim())).map(i => {
      const text = i.text.replace(/\s+/g, " ").trim();
      return {num: i.num, text, refs: refsIn(text), group: groupOf(text)};
    });
  }

  // Table A items named in a lender letter or survey requirements (anywhere in the text).
  function tableAIn(text) {
    const found = new Set();
    const t = text.replace(/\s+/g, " ");
    const re = /Table\s+A[^.]{0,400}/gi; let m;
    while ((m = re.exec(t))) {
      const chunk = m[0];
      const ids = chunk.match(/\b(\d{1,2})(?!\d)(\s*\(\s*[a-c]\s*\)(\s*\(\s*\d\s*\))?)?/g) || [];
      for (let id of ids) {
        id = id.replace(/\s+/g, "");
        const n = parseInt(id, 10);
        if (n >= 1 && n <= 20 && !/^(19|20)\d\d$/.test(id)) {
          const hit = TABLE_A.find(x => x.id === id) || TABLE_A.find(x => x.id === String(n));
          if (hit) found.add(hit.id);
        }
      }
    }
    return TABLE_A.filter(x => found.has(x.id));
  }

  function facts(text) {
    const t = text.replace(/\s+/g, " ");
    const pick = re => { const m = t.match(re); return m ? m[1].trim() : null; };
    return {
      gf: pick(/\bG\.?\s?F\.?\s*(?:No\.?|Number|#)\s*:?\s*([A-Z0-9][A-Z0-9-]{3,})/i),
      effective: pick(/Effective\s+Date\s*:?\s*([A-Z][a-z]+\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})/i),
      county: pick(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+County,\s+Texas/),
      insurer: pick(/\b([A-Z][A-Za-z&.' ]{3,60}?(?:Title|Guaranty)\s+(?:Insurance\s+)?Company)\b/)
    };
  }

  function organize(fullText) {
    const text = fullText.replace(/\r/g, "");
    const schB = section(text, /SCHEDULE\s+B\b/i, /SCHEDULE\s+C\b|SCHEDULE\s+D\b|CONDITIONS\s+AND\s+STIPULATIONS/i);
    const items = schB ? itemsOf(schB) : [];
    const groups = GROUPS.map(g => ({id: g.id, label: g.label, note: g.note, shown: g.shown, items: items.filter(i => i.group === g.id)})).filter(g => g.items.length);
    const refs = items.reduce((n, i) => n + i.refs.length, 0);
    return {facts: facts(text), foundScheduleB: !!schB, items, groups, refCount: refs, tableA: tableAIn(text)};
  }

  const api = {organize, itemsOf, refsIn, groupOf, tableAIn, linesFromItems, facts, TABLE_A, GROUPS};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ASCOrganizer = api;
})(typeof window !== "undefined" ? window : globalThis);
