// Pakistan: landslide risk from the National Disaster Management Authority's weather advisories (https://ndma.gov.pk/advisories, PDF files).
// NDMA has no landslide warning of its own: when the Met Department forecasts heavy rain or snow, the advisory's "likely impacts" section can say
// "... may cause road closure due to landslides/avalanche in vulnerable areas of upper Khyber Pakhtunkhwa (Dir, Chitral, Swat ...), Gilgit-Baltistan, Murree ... during the forecast period".
// Only that impact sentence is used; the long safety checklists that also say "landslide" are ignored. A GitHub job turns the PDFs into JSON (scripts/pk-landslide.mjs);
// the Worker matches a place to the named districts. Format checked against the advisory of 17 Dec 2026 (fixtures/ndma-advisory.txt); no other advisory has been seen.

const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 }
const PKT = 5 * 3600e3
const squash = (s) => String(s).replace(/\s+/g, ' ').replace(/(\d+)\s+(st|nd|rd|th)\b/gi, '$1$2').trim() // "19 th" -> "19th"
const pktMs = (y, m, d, h = 0, min = 0) => Date.UTC(y, m, d, h, min) - PKT // a Pakistan-time clock reading as an instant

export const LANDSLIDE_RE = /landslides?|land slides?|mudslides?|rockfalls?|slope failures?/i
const ADVICE_RE = /^\W*(?:\(?[a-z]\)\s*)?(?:avoid|do not|don't|strictly|exercise|remain|keep|ensure|in case|never|stay|be careful|follow)\b/i // safety checklist lines, not forecasts

export function parseAreas(str) { // "upper Khyber Pakhtunkhwa (Dir, Chitral, Swat), Gilgit-Baltistan, Murree, Galliyat and Kashmir" -> ["Dir","Chitral","Swat","Gilgit-Baltistan","Murree","Galliyat","Kashmir"]
  const names = []
  const rest = String(str).replace(/([^(),]*)\(([^)]*)\)/g, (_, _head, inner) => { names.push(...inner.split(/,|\band\b|&/)); return '' }) // "province (districts)": the districts only, not the whole province
  names.push(...rest.split(/,|\band\b|&/))
  return [...new Set(names.map((n) => n.replace(/\b(?:the|vulnerable|areas?|parts?|of|upper|lower|northern|southern|central|western|eastern|valleys?|region|districts?)\b/gi, ' ').replace(/[^A-Za-z\- ]/g, ' ').replace(/\s+/g, ' ').trim()).filter((n) => n.length >= 3))]
}

export function parseNdma(text, url = '') {
  const t = squash(text)
  const d = t.match(/Dated:\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/)
  const issued = d && MONTHS[d[2].toLowerCase()] != null ? pktMs(+d[3], MONTHS[d[2].toLowerCase()], +d[1]) : null
  const subj = (t.match(/Subject:\s*(.{10,260}?)(?:\s+Pakistan Meteorological Department|\s+PMD\b|$)/) || [])[1] || ''
  // validity from the subject: "... from 19th (Night) to 21st December 2026"
  const v = subj.match(/(\d{1,2})(?:st|nd|rd|th)?\s*(?:([A-Za-z]+)\s*)?(?:\([^)]*\)\s*)?(?:to|till|until|-)\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})/i)
  let from = null, to = null, assumed = false
  if (v && MONTHS[v[4].toLowerCase()] != null) {
    const m2 = MONTHS[v[4].toLowerCase()], m1 = v[2] && MONTHS[v[2].toLowerCase()] != null ? MONTHS[v[2].toLowerCase()] : m2
    from = pktMs(+v[5], m1, +v[1]); to = pktMs(+v[5], m2, +v[3], 23, 59)
  } else if (issued != null) { from = issued; to = issued + 2 * 86400e3; assumed = true } // no dates in the subject: two days from the date of issue
  if (from == null) return null
  const impacts = []
  for (const s of t.split(/(?<=\.)\s+(?=[A-Z(]|[a-z]\.\s)/)) {
    if (!LANDSLIDE_RE.test(s) || ADVICE_RE.test(s.replace(/^[a-z]\.\s*/, '')) || !/\b(may|might|likely|expected|possible|could)\b/i.test(s)) continue
    const where = s.match(/\b(?:in|over|across)\s+(?:the\s+)?(?:vulnerable\s+)?(?:areas?\s+of\s+)?(.+?)(?:\s+during\b|\s+on\s+\d|\s+from\s+\d|\.$|$)/i)
    const areas = where ? parseAreas(where[1]) : []
    if (!areas.length) continue
    impacts.push({ text: s.replace(/^[a-z]\.\s*/, '').trim().slice(0, 500), areas, level: /very heavy|extremely heavy|torrential|heavy to very heavy/i.test(s) ? 'orange' : 'yellow' })
  }
  return { url, issued: issued != null ? new Date(issued).toISOString() : null, from: new Date(from).toISOString(), to: new Date(to).toISOString(), assumed, subject: subj.slice(0, 200), impacts }
}

const words = (s) => String(s || '').toLowerCase().replace(/\b(district|division|city|tehsil|province|municipality)\b/g, ' ').split(/[^a-z]+/).filter(Boolean)
// place = Nominatim address { state, state_district, county, city, town, village }; an area matches when all its words appear in one of the place's names
// ("Dir" is in "Upper Dir District"; "Gilgit-Baltistan" is the state of Gilgit; "Kashmir" is in "Azad Kashmir").
export function placeInAreas(areas, place) {
  const names = ['state', 'state_district', 'county', 'city', 'town', 'village', 'suburb'].map((k) => new Set(words(place?.[k]))).filter((s) => s.size)
  return areas.find((a) => { const w = words(a); return w.length && names.some((n) => w.every((x) => n.has(x))) }) || null
}

export function ndmaAlerts(advisories, place, now = Date.now()) {
  const out = []
  for (const a of advisories || []) {
    const from = Date.parse(a.from), to = Date.parse(a.to)
    if (!(Number.isFinite(from) && Number.isFinite(to)) || to < now || from > now + 36 * 3600e3) continue
    for (const [i, im] of (a.impacts || []).entries()) {
      const hit = placeInAreas(im.areas, place)
      if (!hit) continue
      out.push({
        id: 'ndma-' + (a.issued || a.from) + '-' + i, source: 'NDMA Pakistan (weather advisory that mentions landslides)', level: im.level, severity: im.level === 'orange' ? 'warning' : 'watch',
        title: 'NDMA advisory: landslide risk', text: im.text, area: im.areas.join(', '), from: a.from, until: a.to, language: 'en', url: a.url || 'https://ndma.gov.pk/advisories',
      })
    }
  }
  return out
}
