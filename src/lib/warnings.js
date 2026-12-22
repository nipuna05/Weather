import { km } from './api'
import { t } from '../i18n'
import { whereIs } from './places'

async function getJson(url, opts) {
  const r = await fetch(url, opts)
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`)
  return r.json()
}

// Rough boxes only decide which official feed is worth asking; the feed itself decides if a warning applies.
const inBox = (lat, lon, [s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e
export const OFFICIAL = [
  { id: 'nws', country: 'United States', agency: 'US National Weather Service', box: [17, -180, 72, -64] },
  { id: 'eccc', country: 'Canada', agency: 'Environment and Climate Change Canada', box: [41, -141, 84, -52] },
  { id: 'metno', country: 'Norway', agency: 'Norwegian Meteorological Institute (text in Norwegian)', box: [57, 4, 81.5, 35] },
]
// MeteoAlarm (about 37 European countries) is read through our own proxy because its feeds block browsers (see worker/).
export const METEOALARM_URL = (import.meta.env.VITE_METEOALARM_PROXY_URL || '').replace(/\/$/, '')
if (METEOALARM_URL) OFFICIAL.push({ id: 'dmc', country: 'Sri Lanka (DMC)', agency: 'Disaster Management Centre, Sri Lanka', box: [5.6, 79.3, 10.1, 82.2] })
if (METEOALARM_URL) OFFICIAL.push({ id: 'meteoalarm', country: 'Europe (MeteoAlarm)', agency: 'MeteoAlarm (EUMETNET national weather services)', box: [34, -25, 72, 45] })
// National CAP feeds (Brazil, Africa, Middle East, Caribbean, Pacific ...) through the same proxy: it knows which countries it can answer for. Asked only where no other feed above applies.
if (METEOALARM_URL) OFFICIAL.push({ id: 'cap', country: 'National CAP feeds (INMET Brazil, Mauritius, Botswana, Egypt ...)', agency: 'National weather services (CAP feeds)', box: [-90, -180, 90, 180] })
export const coveringFeeds = (lat, lon) => {
  const f = OFFICIAL.filter((x) => inBox(lat, lon, x.box))
  return f.length > 1 && f.some((x) => x.id === 'cap') ? f.filter((x) => x.id !== 'cap') : f // US, Canada, Norway, Europe, Sri Lanka have their own feed
}

const SEV = { yellow: 'watch', orange: 'warning', red: 'extreme' }

// ---- US ----
async function nws(lat, lon) {
  let d
  try { d = await getJson(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { Accept: 'application/geo+json' } }) }
  catch (e) { if (/^40[04] /.test(e.message)) return null; throw e } // point is outside the US: this feed does not apply
  
  return d.features.map((f) => ({
    id: f.id, source: 'US National Weather Service', title: f.properties.event, text: f.properties.headline, area: f.properties.areaDesc,
    severity: ['Extreme', 'Severe'].includes(f.properties.severity) ? 'extreme' : f.properties.severity === 'Moderate' ? 'warning' : 'watch', until: f.properties.ends || f.properties.expires,
  }))
}

// ---- Canada ----
async function eccc(lat, lon) {
  const e = 0.03
  const d = await getJson(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=50&bbox=${lon - e},${lat - e},${lon + e},${lat + e}`)
  return d.features.filter((f) => f.properties.status_en !== 'ended' && (!f.geometry || inPoly(lon, lat, f.geometry))).map((f) => {
    const p = f.properties
    return { id: f.id, source: 'Environment Canada', title: p.alert_name_en.replace(/^./, (c) => c.toUpperCase()) + (p.risk_colour_en ? ` (${p.risk_colour_en})` : ''), text: (p.alert_text_en || '').split('\n\n')[0],
      area: p.feature_name_en, severity: SEV[p.risk_colour_en] ?? 'watch', until: p.event_end_datetime || p.expiration_datetime }
  })
}

// ---- Norway ----
function inRing(x, y, ring) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const inPoly = (x, y, g) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)))
}
let metnoCache
async function metno(lat, lon) {
  if (!metnoCache || Date.now() - metnoCache.t > 120000) metnoCache = { t: Date.now(), p: getJson('https://api.met.no/weatherapi/metalerts/2.0/current.json') }
  const d = await metnoCache.p
  return d.features.filter((f) => f.geometry && inPoly(lon, lat, f.geometry)).map((f) => {
    const p = f.properties
    return { id: p.id, source: 'MET Norway', title: p.eventAwarenessName || p.event, text: p.description + (p.instruction ? ' ' + p.instruction : ''), area: p.area,
      severity: SEV[(p.riskMatrixColor || '').toLowerCase()] ?? 'watch', until: p.eventEndingTime }
  })
}

// ---- Europe via the MeteoAlarm proxy ----
async function meteoalarm(lat, lon) {
  const d = await getJson(`${METEOALARM_URL}/?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`)
  if (d.status === 'outside') return null // not a MeteoAlarm country (or Norway, which MET Norway covers directly)
  if (d.status !== 'ok') throw new Error('meteoalarm ' + d.status)
  const mark = (a, broad) => ({ ...a, area: broad ? `${t('ma.elsewhere', { country: d.country })} ${a.area}` : a.area, broad })
  return [...d.matched.map((a) => mark(a, false)), ...d.national.map((a) => mark(a, true))]
}

// ---- Other countries via the proxy's /cap route (alerts matched to the point by polygon/circle on the server) ----
async function cap(lat, lon) {
  const d = await getJson(`${METEOALARM_URL}/cap?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`)
  if (d.status === 'outside') return null // no connected national feed for this country
  if (d.status !== 'ok') throw new Error('cap ' + d.status)
  const country = d.covered?.[0] ?? ''
  return d.alerts.map((a) => ({ id: a.id, source: a.agency, title: a.title, text: [a.text, a.instruction].filter(Boolean).join(' '), area: a.broad ? `${t('ma.elsewhere', { country })} ${a.area}`.trim() : a.area,
    severity: a.severity, from: a.from, until: a.until, url: a.url, broad: !!a.broad }))
}

// ---- Sri Lanka: Disaster Management Centre bulletins (read through the same proxy) ----
const HOURS = 3600e3
async function dmc() {
  const d = await getJson(`${METEOALARM_URL}/lk`)
  if (d.status !== 'ok') throw new Error('dmc ' + d.status)
  const fresh = (x, h) => x && Date.now() - Date.parse(x.time) < h * HOURS
  const out = [], base = { source: 'Disaster Management Centre (Sri Lanka)', area: 'Sri Lanka' }
  for (const e of d.emergency ?? []) out.push({ ...base, id: 'dmc-em-' + e.title, title: e.title, text: e.text, severity: 'warning', from: e.time, url: e.url })
  const w = (d.reports.weather ?? []).find((x) => /advisory|warning|alert|cyclone|depression|low.pressure/i.test(x.title))
  if (fresh(w, 36)) out.push({ ...base, id: 'dmc-w-' + w.time, title: w.title, text: t('lk.openReport'), severity: 'watch', from: w.time, url: w.url })
  const l = (d.reports.landslide ?? [])[0]
  if (fresh(l, 48)) out.push({ ...base, id: 'dmc-l-' + l.time, title: t('lk.landslide'), text: t('lk.openReport'), severity: 'info', from: l.time, url: l.url, source: base.source + ' · NBRO' })
  const r = (d.reports.river ?? [])[0]
  if (fresh(r, 24)) out.push({ ...base, id: 'dmc-r-' + r.time, title: t('lk.riverReport'), text: t('lk.openReport'), severity: 'info', from: r.time, url: r.url })
  return out
}

const RUN = { nws, eccc, metno, meteoalarm, dmc, cap }
// Official alerts for the place AND for cities around it: the extra ones are marked `near` with their distance. Cached 5 minutes (it asks up to 7 places).
const aroundCache = new Map()
export function fetchOfficialAround(origin, points) {
  const key = origin.lat.toFixed(2) + ',' + origin.lon.toFixed(2), hit = aroundCache.get(key)
  if (hit && Date.now() - hit.t < 300000) return hit.p
  const p = Promise.all([fetchOfficial(origin.lat, origin.lon), ...points.slice(0, 6).map((q) => fetchOfficial(q.lat, q.lon).catch(() => null))]).then(([main, ...rest]) => {
    const seen = new Set(main.alerts.map((a) => a.id)), extra = []
    rest.forEach((r, i) => { for (const a of r?.alerts ?? []) if (!seen.has(a.id)) { seen.add(a.id); extra.push({ ...a, near: true, d: points[i].d, area: a.area || points[i].name }) } })
    return { ...main, alerts: [...main.alerts, ...extra] }
  })
  aroundCache.set(key, { t: Date.now(), p })
  p.catch(() => aroundCache.delete(key))
  return p
}
// Returns { alerts, status:[{agency, ok, count}] } so the UI can say honestly what was and wasn't checked.
export async function fetchOfficial(lat, lon) {
  const feeds = coveringFeeds(lat, lon)
  const res = await Promise.allSettled(feeds.map((f) => RUN[f.id](lat, lon)))
  const alerts = [], status = []
  res.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value === null) return
    if (r.status === 'fulfilled') { alerts.push(...r.value); status.push({ agency: feeds[i].agency, ok: true, count: r.value.length }) }
    else status.push({ agency: feeds[i].agency, ok: false, count: 0 })
  })
  return { alerts, status, feeds }
}

// ---- Worldwide hazards (not warnings): GDACS (UN/EU disaster alerts) + NASA EONET ----
const GDACS_TYPES = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire', TS: 'Tsunami' }
export async function fetchHazards(lat, lon, radius = 400) {
  const [g, n] = await Promise.allSettled([
    getJson('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP'),
    getJson('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=10'),
  ])
  const out = []
  if (g.status === 'fulfilled') for (const f of g.value.features) {
    const p = f.properties, c = f.geometry?.type === 'Point' ? f.geometry.coordinates : null
    if (!c) continue
    const d = km(lat, lon, c[1], c[0])
    if (p.iscurrent === 'false') continue
    if (d <= radius || (p.alertlevel !== 'Green' && d <= Math.max(1500, radius))) out.push({ id: 'g' + p.eventid + p.eventtype, source: 'GDACS (UN/EU)', kind: GDACS_TYPES[p.eventtype] ?? p.eventtype, title: p.name, text: p.severitydata?.severitytext, level: p.alertlevel, d, where: whereIs(c[1], c[0], p.country), url: p.url?.report, time: p.fromdate })
  }
  if (n.status === 'fulfilled') for (const e of n.value.events) {
    const last = e.geometry[e.geometry.length - 1]
    if (last?.type !== 'Point') continue
    const d = km(lat, lon, last.coordinates[1], last.coordinates[0])
    const limit = e.categories[0]?.id === 'wildfires' ? Math.min(150, radius) : radius // wildfires are very numerous, keep only close ones
    if (d <= limit) out.push({ id: e.id, source: 'NASA EONET', kind: e.categories[0]?.title, title: e.title, text: null, level: null, d, where: whereIs(last.coordinates[1], last.coordinates[0]), url: e.sources?.[0]?.url ?? e.link, time: last.date })
  }
  return { items: out.sort((a, b) => a.d - b.d), ok: { gdacs: g.status === 'fulfilled', eonet: n.status === 'fulfilled' } }
}

// Official warnings for several points (area view): de-duplicated, only feeds that cover each point are asked.
export async function fetchOfficialMany(points) {
  const res = await Promise.all(points.slice(0, 25).map((p) => fetchOfficial(p.lat, p.lon)))
  const seen = new Set(), alerts = [], statusMap = new Map()
  for (const r of res) {
    for (const a of r.alerts) if (!seen.has(a.id)) { seen.add(a.id); alerts.push(a) }
    for (const s of r.status) { const o = statusMap.get(s.agency); statusMap.set(s.agency, { agency: s.agency, ok: (o ? o.ok : true) && s.ok }) }
  }
  return { alerts, status: [...statusMap.values()], feeds: [...statusMap.keys()] }
}
