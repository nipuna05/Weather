// Generic CAP (Common Alerting Protocol) support for national weather-warning feeds outside Europe, North America, Norway and Sri Lanka.
// Used by scripts/cap-world.mjs (builds the snapshot cap-world.json on the data branch) and by the Worker route /cap (reads the snapshot, matches a point).
// Everything here is pure (no network) so it can be tested offline.

const tag = (xml, name) => {
  const m = new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(xml)
  return m ? unescapeXml(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).trim() : ''
}
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`, 'g'))].map((m) => unescapeXml(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).trim())
const blocks = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`, 'g'))].map((m) => m[1])
export function unescapeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
}

// CAP severity -> the app's four levels. Minor/Moderate are "watch" (be aware), Severe "warning", Extreme "extreme"; Unknown is dropped by the caller.
export const SEVERITY = { extreme: 'extreme', severe: 'warning', moderate: 'watch', minor: 'watch' }

// RSS list of a source on the WMO Alert Hub: the link of each item is one CAP XML file.
export function parseRss(xml) {
  return blocks(xml, 'item').map((it) => ({ link: tag(it, 'link'), title: tag(it, 'title'), pubDate: tag(it, 'pubDate') })).filter((x) => /^https?:\/\//.test(x.link))
}

const num = (s) => Number(s)
export function parsePolygon(s) {
  const pts = s.trim().split(/\s+/).map((p) => p.split(',').map(num))
  return pts.every((p) => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) && pts.length >= 3 ? pts : null
}
export function parseCircle(s) {
  const m = /^\s*(-?[\d.]+),(-?[\d.]+)\s+([\d.]+)\s*$/.exec(s)
  return m ? [num(m[1]), num(m[2]), num(m[3])] : null
}

// One CAP XML -> a compact alert, or null when it must not be shown (test / exercise / draft messages, no usable information).
// A Cancel message returns { cancel: true, references: [identifier, ...] } so the caller can drop what it replaces.
export function parseCap(xml, opts = {}) {
  const status = tag(xml, 'status'), msgType = tag(xml, 'msgType')
  if (status && status !== 'Actual') return null // Test, Exercise, System, Draft: never shown as a warning
  const id = tag(xml, 'identifier')
  const references = tag(xml, 'references').split(/\s+/).map((r) => r.split(',')[1]).filter(Boolean)
  if (msgType === 'Cancel') return { cancel: true, id, references }
  const infos = blocks(xml, 'info')
  if (!infos.length) return null
  // prefer the language the app can show (the hub gives one language per source; some CAP files carry several)
  const info = infos.find((i) => /^en/i.test(tag(i, 'language'))) || infos[0]
  const severity = SEVERITY[tag(info, 'severity').toLowerCase()]
  const urgency = tag(info, 'urgency')
  if (!severity || urgency === 'Past') return null
  const areas = blocks(info, 'area')
  const polygons = [], circles = [], names = []
  for (const a of areas) {
    const n = tag(a, 'areaDesc'); if (n) names.push(n)
    for (const p of tags(a, 'polygon')) { const g = parsePolygon(p); if (g) polygons.push(g) }
    for (const c of tags(a, 'circle')) { const g = parseCircle(c); if (g) circles.push(g) }
  }
  const sent = tag(xml, 'sent')
  const from = tag(info, 'onset') || tag(info, 'effective') || sent
  const until = tag(info, 'expires')
  const event = tag(info, 'event'), headline = tag(info, 'headline')
  const cc = opts.cc
  return {
    id: 'cap:' + id, cc, agency: tag(info, 'senderName') || opts.agency || tag(xml, 'sender'),
    title: headline || event || 'Weather warning', event, text: tag(info, 'description'), instruction: tag(info, 'instruction'),
    area: names.join('; '), severity, urgency, certainty: tag(info, 'certainty'), from: iso(from), until: iso(until), sent: iso(sent),
    url: tag(info, 'web') || opts.url || null, language: tag(info, 'language') || opts.language || null,
    polygons, circles, references, msgType, whole: !polygons.length && !circles.length, // no geometry: the whole country (see matchAlert)
  }
}
const iso = (s) => { const t = Date.parse(s); return Number.isFinite(t) ? new Date(t).toISOString() : null }

// Remove every alert that a later message (Update or Cancel) replaces.
export function dropReplaced(alerts) {
  const gone = new Set()
  for (const a of alerts) for (const r of a.references || []) gone.add('cap:' + r)
  return alerts.filter((a) => !a.cancel && !gone.has(a.id))
}

// ---- geometry ----
export function inPolygon(lat, lon, poly) { // ray casting; poly = [[lat, lon], ...]
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j]
    if ((xi > lon) !== (xj > lon) && lat < ((yj - yi) * (lon - xi)) / (xj - xi) + yi) inside = !inside
  }
  return inside
}
export function km(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
export function matchGeometry(al, lat, lon) {
  if (al.polygons?.some((p) => inPolygon(lat, lon, p))) return true
  return !!al.circles?.some(([la, lo, r]) => km(lat, lon, la, lo) <= r)
}

// An alert shows for a place when: geometry contains the point; or it has no geometry and the place is in the source's country ("whole country", flagged broad).
// ctx.country = ISO code of the place (lowercase), ctx.now = ms.
export function matchAlert(al, lat, lon, ctx) {
  const now = ctx.now ?? Date.now()
  if (al.until && Date.parse(al.until) < now) return null // already over
  if (al.from && Date.parse(al.from) > now + 36 * 3600e3) return null // more than 36 h away
  if (al.whole) return ctx.country && al.cc && ctx.country === al.cc ? { ...al, broad: true } : null
  return matchGeometry(al, lat, lon) ? { ...al, broad: false } : null
}

// ---- Brazil INMET ----
const INMET_SEV = { 'perigo potencial': 'watch', perigo: 'warning', 'grande perigo': 'extreme' }
export function geojsonPolygons(g) {
  const out = []
  const ring = (r) => r.map(([lo, la]) => [la, lo])
  const walk = (x) => { if (!x) return; if (x.type === 'Polygon') out.push(ring(x.coordinates[0])); else if (x.type === 'MultiPolygon') x.coordinates.forEach((p) => out.push(ring(p[0]))); else if (x.type === 'GeometryCollection') x.geometries.forEach(walk); else if (x.type === 'Feature') walk(x.geometry) }
  walk(g)
  return out
}
// data_inicio is a date at midnight UTC and hora_inicio the local time; Brazil is mostly UTC-3 (an approximation inside the Amazon states, flagged by the 1 h tolerance of matchAlert's windows).
const brTime = (d, h) => { const day = String(d || '').slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(day)) return null; const t = Date.parse(`${day}T${/^\d\d:\d\d$/.test(h) ? h : '00:00'}:00-03:00`); return Number.isFinite(t) ? new Date(t).toISOString() : null }
export function inmetAlerts(json) {
  const all = [...(json?.hoje || []), ...(json?.futuro || [])]
  return all.filter((a) => !a.encerrado).map((a) => {
    const severity = INMET_SEV[String(a.severidade || '').trim().toLowerCase()]
    let geo = null; try { geo = typeof a.poligono === 'string' ? JSON.parse(a.poligono) : a.poligono } catch { /* no usable polygon */ }
    const polygons = geojsonPolygons(geo).map((p) => thin(p))
    if (!severity || !polygons.length) return null // without a polygon we cannot say where it applies
    return {
      id: 'inmet:' + (a.id_aviso ?? a.id) + ':' + (a.id_sequencia ?? 1), cc: 'br', agency: 'INMET (Brazil, text in Portuguese)', title: a.descricao || 'Aviso meteorológico', event: a.descricao || '',
      text: Array.isArray(a.riscos) ? a.riscos.join(' ') : String(a.riscos || ''), instruction: Array.isArray(a.instrucoes) ? a.instrucoes.join(' ') : String(a.instrucoes || ''),
      area: a.estados || '', severity, urgency: '', certainty: '', from: brTime(a.data_inicio, a.hora_inicio), until: brTime(a.data_fim, a.hora_fim), sent: null,
      url: 'https://alertas2.inmet.gov.br/', language: 'pt', polygons, circles: [], references: [], msgType: 'Alert', whole: false,
    }
  }).filter(Boolean)
}
// keep snapshots small: round to 3 decimals (~100 m) and drop near-duplicate points; never below 4 points
export function thin(poly, max = 400) {
  const r = poly.map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]).filter((p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1])
  if (r.length <= max) return r
  const step = Math.ceil(r.length / max)
  const out = r.filter((_, i) => i % step === 0)
  return out.length >= 4 ? out : r
}

// Sources on the WMO Alert Hub (https://cap-sources.s3.amazonaws.com/<id>/rss.xml) that had alerts in the last ~13 months when this list was made (22 Dec 2026, from a scan of all 456 English/one-language sources).
// The other ~430 hub sources only carry 2018 sample data or nothing. `cc` = ISO country; the script drops stale and test alerts on every run, so a quiet source just returns nothing.
export const WORLD_SOURCES = [
  { id: 'bh-meteo-en', cc: 'bh', country: 'Bahrain' },
  { id: 'bw-met-en', cc: 'bw', country: 'Botswana' },
  { id: 'bz-nms-en', cc: 'bz', country: 'Belize' },
  { id: 'cm-meteo-en', cc: 'cm', country: 'Cameroon' },
  { id: 'eg-ema-en', cc: 'eg', country: 'Egypt' },
  { id: 'fm-gov-en', cc: 'fm', country: 'Micronesia' },
  { id: 'gy-hms-en', cc: 'gy', country: 'Guyana' },
  { id: 'ir-irimo-en', cc: 'ir', country: 'Iran' },
  { id: 'jo-meteo-en', cc: 'jo', country: 'Jordan' },
  { id: 'ki-gov-en', cc: 'ki', country: 'Kiribati' },
  { id: 'mg-meteo-en', cc: 'mg', country: 'Madagascar' },
  { id: 'mn-namem-en', cc: 'mn', country: 'Mongolia' },
  { id: 'mu-mms-en', cc: 'mu', country: 'Mauritius' },
  { id: 'ng-nimet-en', cc: 'ng', country: 'Nigeria' },
  { id: 'nr-gov-en', cc: 'nr', country: 'Nauru' },
  { id: 'nu-gov-en', cc: 'nu', country: 'Niue' },
  { id: 'pg-gov-en', cc: 'pg', country: 'Papua New Guinea' },
  { id: 'pk-pmd-en', cc: 'pk', country: 'Pakistan' },
  { id: 'py-dmh-en', cc: 'py', country: 'Paraguay' },
  { id: 'qa-caa-en', cc: 'qa', country: 'Qatar' },
  { id: 'sb-met-en', cc: 'sb', country: 'Solomon Islands' },
  { id: 'sz-met-en', cc: 'sz', country: 'Eswatini' },
  { id: 'tc-gov-en', cc: 'tc', country: 'Turks and Caicos' },
  { id: 'tz-tma-en', cc: 'tz', country: 'Tanzania' },
  { id: 'vu-vmgd-en', cc: 'vu', country: 'Vanuatu' },
]
