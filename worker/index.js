// SkyPulse MeteoAlarm proxy (Cloudflare Worker).
// MeteoAlarm's public warning feeds send no CORS headers, so browsers cannot read them directly.
// GET /?lat=..&lon=..  ->  { status, country, matched:[...], national:[...], updated }
//   matched  = warnings whose area contains the point (polygon test) or whose MeteoAlarm region code (EMMA_ID) contains it
//   national = warnings for the same country whose area could not be matched to the point (feeds that only give NUTS codes or names)
// Source data: MeteoAlarm (EUMETNET) national feeds. Region lookup: MeteoAlarm EMMA_ID layer hosted by GeoSphere Austria.

import { JMA_TITLE, jmaRegion, parseJmaLandslide, jmaAlerts } from './jma.js'
import { sachetAlerts } from './india.js'
import { bipadAlerts, LANDSLIDE_HAZARD } from './nepal.js'
import { parseBmdRss, parseBmdCap, bmdAlerts } from './bangladesh.js'
import { metarStations, metarBox } from './metar.js'
import { parseCad, mergeSpace, spaceUrl, SPACE_QUERIES } from './space.js'
import { parseGvp } from './volcano.js'
import { ndmaAlerts } from './pakistan.js'
import { matchAlert } from './cap.js'

const FEED = 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-'
const REGIONS = 'https://gis.geosphere.at/maps/rest/services/Hosted/MeteoAlarm_Gap_Analysis_2026_WFL1/FeatureServer/3/query'
const MAX_BYTES = 12 * 1024 * 1024 // the Netherlands feed alone can exceed 25 MB; a free Worker cannot parse that in time

const SLUG = {
  AD: 'andorra', AT: 'austria', BE: 'belgium', BA: 'bosnia-herzegovina', BG: 'bulgaria', HR: 'croatia', CY: 'cyprus', CZ: 'czechia',
  DK: 'denmark', EE: 'estonia', FI: 'finland', FR: 'france', DE: 'germany', GR: 'greece', HU: 'hungary', IS: 'iceland', IE: 'ireland',
  IL: 'israel', IT: 'italy', LV: 'latvia', LT: 'lithuania', LU: 'luxembourg', MT: 'malta', MD: 'moldova', ME: 'montenegro',
  NL: 'netherlands', MK: 'republic-of-north-macedonia', NO: 'norway', PL: 'poland', PT: 'portugal', RO: 'romania', RS: 'serbia',
  SK: 'slovakia', SI: 'slovenia', ES: 'spain', SE: 'sweden', CH: 'switzerland', UA: 'ukraine', GB: 'united-kingdom',
}
// Countries missing from the region layer: rough boxes [south, west, north, east]; the polygon test makes border overlap harmless.
const FALLBACK = {
  GB: [49.8, -8.7, 60.9, 1.8], SE: [55.2, 10.9, 69.1, 24.2], CH: [45.8, 5.9, 47.9, 10.6], EE: [57.5, 21.7, 59.7, 28.2],
  LU: [49.4, 5.7, 50.2, 6.6], AD: [42.4, 1.4, 42.7, 1.8], UA: [44.3, 22.1, 52.4, 40.3], CY: [34.5, 32.2, 35.8, 34.7], MT: [35.7, 14.1, 36.1, 14.6],
}
const SEV = { yellow: 'watch', orange: 'warning', red: 'extreme' }
const LEVEL = { 2: 'yellow', 3: 'orange', 4: 'red' }

const cors = (req, env) => {
  const allow = (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim())
  const o = req.headers.get('Origin') || ''
  return { 'Access-Control-Allow-Origin': allow.includes('*') ? '*' : allow.includes(o) ? o : allow[0], Vary: 'Origin' }
}
const json = (body, req, env, ttl = 120) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${ttl}`, ...cors(req, env) } })

async function regionAt(lat, lon) {
  const u = new URL(REGIONS)
  u.search = new URLSearchParams({ geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'code,country,name', returnGeometry: 'false', f: 'json' })
  const r = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } })
  if (!r.ok) throw new Error('region lookup ' + r.status)
  const d = await r.json()
  const f = (d.features || []).map((x) => x.attributes)
  return { country: f[0]?.country || null, codes: f.map((x) => x.code), names: f.map((x) => x.name) }
}

function inRing(x, y, ring) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
// CAP polygons are "lat,lon lat,lon ..." strings
const inCapPolygon = (lat, lon, s) => inRing(lon, lat, s.trim().split(/\s+/).map((p) => p.split(',').map(Number).reverse()))
const inCapCircle = (lat, lon, s) => {
  const [c, r] = s.trim().split(/\s+/); const [clat, clon] = c.split(',').map(Number)
  const dx = (lon - clon) * Math.cos((clat * Math.PI) / 180) * 111.32, dy = (lat - clat) * 110.57
  return Math.hypot(dx, dy) <= Number(r)
}

const pick = (infos) => infos.find((i) => /^en/i.test(i.language)) || infos[0]
const param = (info, name) => (info.parameter || []).find((p) => p.valueName === name)?.value || ''

function normalise(alert, info, matchedBy) {
  const level = Number((param(info, 'awareness_level').match(/^\s*(\d)/) || [])[1])
  const colour = LEVEL[level]
  if (!colour) return null // level 1 (green) means no warning
  const type = param(info, 'awareness_type').split(';').slice(1).join(';').trim()
  const areas = (info.area || []).map((a) => a.areaDesc).filter(Boolean)
  return {
    id: alert.identifier, source: 'MeteoAlarm' + (info.senderName ? ` · ${info.senderName}` : ''), title: `${info.event || type}${colour ? ` (${colour})` : ''}`,
    text: [info.headline, info.description, info.instruction].filter(Boolean).join(' ').slice(0, 700), area: areas.join(', ').slice(0, 240),
    severity: SEV[colour], until: info.expires || null, from: info.onset || info.effective || null, language: info.language, match: matchedBy,
    url: info.web || null,
  }
}

async function loadFeed(slug) {
  const r = await fetch(FEED + slug, { cf: { cacheTtl: 300, cacheEverything: true } })
  if (!r.ok) throw new Error(`feed ${slug} ${r.status}`)
  if (Number(r.headers.get('content-length') || 0) > MAX_BYTES) return { tooLarge: true }
  const text = await r.text()
  if (text.length > MAX_BYTES) return { tooLarge: true }
  return { warnings: JSON.parse(text).warnings || [] }
}

function evaluate(warnings, lat, lon, codes, now) {
  const matched = [], national = []
  const seen = new Set()
  for (const w of warnings) {
    const alert = w.alert, infos = alert.info || []
    if (!infos.length) continue
    const first = infos[0]
    if ((first.responseType || []).includes('AllClear')) continue
    const exp = first.expires && Date.parse(first.expires)
    if (exp && exp < now) continue
    const onset = Date.parse(first.onset || first.effective || 0)
    if (onset && onset > now + 48 * 3600e3) continue
    let how = null
    for (const a of first.area || []) {
      if ((a.polygon || []).some((p) => inCapPolygon(lat, lon, p)) || (a.circle || []).some((c) => inCapCircle(lat, lon, c))) { how = 'area'; break }
      if ((a.geocode || []).some((g) => g.valueName === 'EMMA_ID' && codes.includes(g.value))) { how = 'region'; break }
    }
    const out = normalise(alert, pick(infos), how || 'country')
    if (!out || seen.has(out.id)) continue
    seen.add(out.id)
    ;(how ? matched : national).push(out)
  }
  return { matched, national }
}

// ---- Sri Lanka: Disaster Management Centre (dmc.gov.lk) ----
// The DMC publishes no machine-readable alert feed, so this reads its public report listings (title, time, link) and its
// "Emergency Warnings" RSS. The content of each bulletin is a PDF; we only pass on that a bulletin exists and where it is.
const DMC = 'https://www.dmc.gov.lk'
const DMC_LISTS = { weather: 2, landslide: 5, river: 6 }
const decode = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const dmcFetch = (u) => fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkyPulse/1.0)', Accept: 'text/html,application/rss+xml' }, cf: { cacheTtl: 600, cacheEverything: true } })
async function dmcList(typeId) {
  const r = await dmcFetch(`${DMC}/index.php?option=com_dmcreports&view=reports&Itemid=273&report_type_id=${typeId}&lang=en`)
  if (!r.ok) throw new Error('dmc list ' + typeId + ' ' + r.status)
  const html = await r.text(), out = []
  for (const m of html.matchAll(/<tr class="rowdate_\d">([\s\S]*?)<\/tr>/g)) {
    const td = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1])
    const href = (m[1].match(/href="([^"]+)"/) || [])[1]
    const date = decode(td[1] || ''), time = decode(td[2] || '')
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue
    out.push({ title: decode(td[0] || ''), time: `${date}T${/^\d\d:\d\d$/.test(time) ? time : '00:00'}:00+05:30`, url: href ? new URL(href.replace(/&amp;/g, '&'), DMC).href : null })
    if (out.length >= 3) break
  }
  return out
}
async function dmcEmergency() {
  const r = await dmcFetch(`${DMC}/index.php?option=com_content&view=category&layout=blog&id=16&Itemid=237&format=feed&type=rss&lang=en`)
  if (!r.ok) throw new Error('dmc emergency ' + r.status)
  const xml = await r.text()
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 5).map((m) => ({
    title: decode((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, ''),
    text: decode(((m[1].match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '')).slice(0, 400),
    time: (m[1].match(/<pubDate>([^<]*)/) || [])[1] ? new Date(m[1].match(/<pubDate>([^<]*)/)[1]).toISOString() : null,
    url: (m[1].match(/<link>([^<]*)/) || [])[1] || null,
  }))
}
async function sriLanka() {
  const keys = Object.keys(DMC_LISTS)
  const res = await Promise.allSettled([dmcEmergency(), ...keys.map((k) => dmcList(DMC_LISTS[k]))])
  const reports = {}, failed = []
  keys.forEach((k, i) => { if (res[i + 1].status === 'fulfilled') reports[k] = res[i + 1].value; else failed.push(k) })
  if (res[0].status !== 'fulfilled') failed.push('emergency')
  if (failed.length === keys.length + 1) throw new Error('dmc unreachable')
  return { status: 'ok', emergency: res[0].status === 'fulfilled' ? res[0].value : null, reports, failed, updated: new Date().toISOString() }
}

// ---- Official landslide warnings from national agencies (GET /landslide?lat=..&lon=..) ----
// Norway: NVE / Varsom (CAP with polygons). Hong Kong: HKO Landslip Warning. Japan: JMA landslide warnings by municipality. Taiwan: NCDR CAP + SWCB debris-flow open data. India: NDMA Sachet alerts matched by state and district. Nepal: BIPAD portal landslide alerts.
// To add a country: write a function (lat, lon, now) -> alerts[] (or null when the point is not really in that country) and register it in LANDSLIDE_FEEDS with its rough bounding box.
const NVE = 'https://api01.nve.no/hydrology/forecast/landslide/v1.0.10/api/'
const xtag = (s, tag) => { const m = s.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>')); return m ? m[1].replace(/<!\\[CDATA\\[|\\]\\]>/g, '').trim() : '' }
const xmlText = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10)
const COLOUR = { yellow: 'watch', orange: 'warning', red: 'extreme' }

async function nve(lat, lon, now) {
  const feedRes = await fetch(`${NVE}Cap/Feed/${dayStr(now - 6 * 86400e3)}/${dayStr(now + 86400e3)}`, { cf: { cacheTtl: 300, cacheEverything: true } })
  if (!feedRes.ok) throw new Error('nve feed ' + feedRes.status)
  const ids = [...new Set([...(await feedRes.text()).matchAll(/Cap\/Id\/([\w.]+)/g)].map((m) => m[1]))].slice(-24)
  const out = []
  const docs = await Promise.allSettled(ids.map((id) => fetch(`${NVE}Cap/Id/${id}`, { cf: { cacheTtl: 900, cacheEverything: true } }).then((r) => (r.ok ? r.text() : Promise.reject(new Error('cap ' + r.status))))))
  for (const d of docs) {
    if (d.status !== 'fulfilled') continue
    const xml = d.value
    if (/<status>(?!Actual)/.test(xml) || /<msgType>Cancel/.test(xml)) continue
    const infos = xml.split('<info>').slice(1).map((s) => s.split('</info>')[0])
    const info = infos.find((i) => /<language>en/i.test(i)) || infos[0]
    if (!info) continue
    const exp = Date.parse(xtag(info, 'expires')), onset = Date.parse(xtag(info, 'onset') || xtag(info, 'effective'))
    if ((exp && exp < now) || (onset && onset > now + 36 * 3600e3)) continue
    const inside = [...info.matchAll(/<polygon>([^<]+)<\/polygon>/g)].some((p) => inCapPolygon(lat, lon, p[1]))
    if (!inside) continue
    const lvl = (info.match(/awareness_level<\/valueName><value>\s*\d;\s*(\w+)/i) || [])[1]?.toLowerCase()
    if (!COLOUR[lvl]) continue
    const ev = (info.match(/eventAwarenessName<\/valueName><value>([^<]*)/) || [])[1] || xtag(info, 'event')
    out.push({ id: xtag(xml, 'identifier'), source: 'NVE (Varsom), Norway', level: lvl, severity: COLOUR[lvl], title: xmlText(ev), text: xmlText([xtag(info, 'headline'), xtag(info, 'description'), xtag(info, 'instruction')].filter(Boolean).join(' ')).slice(0, 700), area: xmlText(xtag(info.slice(info.indexOf('<area>')), 'areaDesc')), from: xtag(info, 'onset') || xtag(info, 'effective') || null, until: xtag(info, 'expires') || null, language: xtag(info, 'language'), url: xtag(info, 'web') || null })
  }
  return out
}

async function hko(lat, lon, now) {
  const r = await fetch('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=en', { cf: { cacheTtl: 120, cacheEverything: true } })
  if (!r.ok) throw new Error('hko ' + r.status)
  const d = await r.json()
  return Object.entries(d).filter(([code, v]) => (code === 'WL' || /landslip/i.test(v?.name || '')) && v.actionCode !== 'CANCEL').map(([code, v]) => ({
    id: 'hko-' + code + '-' + (v.issueTime || ''), source: 'Hong Kong Observatory', level: 'warning', severity: 'warning', title: v.name || 'Landslip Warning',
    text: 'The Landslip Warning is in force for Hong Kong. Stay away from steep slopes and follow the Observatory and Geotechnical Engineering Office advice.', area: 'Hong Kong', from: v.issueTime || null, until: null, language: 'en', url: 'https://www.hko.gov.hk/en/wxinfo/dailywx/wxwarntoday.htm',
  }))
}

// ---- Japan: JMA landslide warnings, per municipality ----
// State = scheduled snapshot (landslide-jp.json on the data branch, week-long feed) + JMA's fast feed for reports newer than the snapshot.
const JMA_FAST = 'https://www.data.jma.go.jp/developer/xml/feed/extra.xml'
const JMA_SNAPSHOT = 'https://raw.githubusercontent.com/nipuna05/Weather/data/landslide-jp.json'
const GSI = 'https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress'
async function japan(lat, lon) {
  const g = await fetch(`${GSI}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { cf: { cacheTtl: 86400, cacheEverything: true } })
  if (!g.ok) throw new Error('gsi ' + g.status)
  const muni = (await g.json())?.results?.muniCd
  if (!muni) return null // not on Japanese land (sea, Korea, China, Russia ...)
  let snap = null
  try { const r = await fetch(JMA_SNAPSHOT, { cf: { cacheTtl: 60, cacheEverything: true } }); if (r.ok) snap = await r.json() } catch { /* handled below */ }
  const since = snap?.landslideTime ? Date.parse(snap.landslideTime) : 0
  const regions = { ...(snap?.regions || {}) }
  const fast = await fetch(JMA_FAST, { cf: { cacheTtl: 60, cacheEverything: true } })
  if (!fast.ok) throw new Error('jma feed ' + fast.status)
  const newest = new Map()
  for (const e of (await fast.text()).split('<entry>').slice(1)) {
    if (!e.includes(JMA_TITLE)) continue
    const updated = Date.parse(xtag(e, 'updated')), url = (e.match(/<link[^>]*href="([^"]+)"/) || [])[1], reg = jmaRegion(url)
    if (reg && updated > since && (!newest.has(reg) || newest.get(reg).updated < updated)) newest.set(reg, { updated, url })
  }
  const fresh = await Promise.allSettled([...newest].slice(0, 12).map(([reg, e]) => fetch(e.url, { cf: { cacheTtl: 600, cacheEverything: true } }).then((r) => (r.ok ? r.text() : Promise.reject(new Error('jma ' + r.status)))).then((x) => [reg, parseJmaLandslide(x)])))
  let freshFailed = false
  for (const f of fresh) { if (f.status !== 'fulfilled') { freshFailed = true; continue } const [reg, p] = f.value; if (!regions[reg] || p.t > regions[reg].t) regions[reg] = p }
  const alerts = jmaAlerts(regions, muni)
  // Without the snapshot (or with a failed newer report) a missing warning cannot be told apart from "no warning": do not claim all clear.
  if (!alerts.length && (!snap || freshFailed)) throw new Error('jma snapshot unavailable')
  return alerts
}

// ---- Taiwan: NCDR common alerts (CAP) + Soil and Water Conservation Bureau (SWCB) open data ----
// NCDR's feed is open worldwide. SWCB's own open data (data.moa.gov.tw) did not answer from outside Taiwan when tested, so it is a best effort with a short timeout.
const NLSC = 'https://api.nlsc.gov.tw/other/TownVillagePointQuery/'
const NCDR = 'https://alerts.ncdr.nat.gov.tw/RssAtomFeed.ashx'
const SWCB = 'https://data.moa.gov.tw/Service/OpenData/TransService.aspx?UnitId=ofvJwoWC5wum&IsTransData=1'
const tw = (s) => String(s || '').replace(/台/g, '臺').trim()
async function twPlace(lat, lon) {
  const r = await fetch(`${NLSC}${lon.toFixed(5)}/${lat.toFixed(5)}`, { cf: { cacheTtl: 86400, cacheEverything: true } })
  if (!r.ok) throw new Error('nlsc ' + r.status)
  const x = await r.text(), county = tw(xtag(x, 'ctyName'))
  return county ? { county, town: tw(xtag(x, 'townName')), village: tw(xtag(x, 'villageName')) } : null // NO_LAND outside Taiwan
}
function twAreaMatch(areaDesc, p) {
  const d = tw(areaDesc)
  if (p.town && d.includes(p.town)) return d.includes(p.county) || !/[縣市]/.test(d.replace(p.town, '')) // the township, named with or without its county
  return d.includes(p.county) && !/[區鄉鎮市]/.test(d.replace(p.county, '')) // county-wide
}
const TW_SEV = { Extreme: 'red', Severe: 'orange', Moderate: 'yellow', Minor: 'yellow' }
async function ncdr(p, lat, lon, now) {
  const r = await fetch(NCDR, { cf: { cacheTtl: 120, cacheEverything: true } }) // NCDR allows one request per 3 s per client: always go through the cache
  if (!r.ok) throw new Error('ncdr ' + r.status)
  const links = (await r.text()).split('<entry>').slice(1)
    .filter((e) => /土石流|崩塌/.test(xtag(e, 'title') + ((e.match(/<category term="([^"]*)"/) || [])[1] || '')) || /swcb/i.test(xtag(e, 'id')))
    .map((e) => (e.match(/<link[^>]*href="([^"]+)"/) || [])[1]).filter(Boolean).slice(0, 15)
  const out = []
  for (const d of await Promise.allSettled(links.map((u) => fetch(u, { cf: { cacheTtl: 300, cacheEverything: true } }).then((x) => (x.ok ? x.text() : Promise.reject(new Error('cap ' + x.status))))))) {
    if (d.status !== 'fulfilled') continue
    const xml = d.value
    if (!/<status>Actual/.test(xml) || /<msgType>Cancel/.test(xml)) continue
    for (const info of xml.split('<info>').slice(1).map((i) => i.split('</info>')[0])) {
      const exp = Date.parse(xtag(info, 'expires'))
      if (exp && exp < now) continue
      const areas = info.split('<area>').slice(1).map((a) => a.split('</area>')[0])
      const hit = areas.find((a) => twAreaMatch(xtag(a, 'areaDesc'), p) || [...a.matchAll(/<polygon>([^<]+)<\/polygon>/g)].some((m) => inCapPolygon(lat, lon, m[1])))
      if (!hit) continue
      const head = xtag(info, 'headline') || xtag(info, 'event')
      const lvl = /紅色/.test(head) ? 'red' : /黃色/.test(head) ? 'yellow' : TW_SEV[xtag(info, 'severity')] || 'yellow'
      out.push({ id: xtag(xml, 'identifier'), source: (xtag(info, 'senderName') || 'NCDR') + ', Taiwan', level: lvl, severity: COLOUR[lvl], title: xmlText(head), text: xmlText([xtag(info, 'description'), xtag(info, 'instruction')].filter(Boolean).join(' ')).slice(0, 700), area: xmlText(xtag(hit, 'areaDesc')), from: xtag(info, 'onset') || xtag(info, 'effective') || null, until: xtag(info, 'expires') || null, language: xtag(info, 'language') || 'zh-TW', url: xtag(info, 'web') || null })
    }
  }
  return out
}
// Documented fields: AlertType D (debris flow) / L (large-scale landslide), County, Town, Vill, AlertLevel y / r, DebrisNo, LandslideName, LastUpdateDate.
async function swcb(p) {
  const r = await fetch(SWCB, { signal: AbortSignal.timeout(2500), cf: { cacheTtl: 120, cacheEverything: true } })
  if (!r.ok) throw new Error('swcb ' + r.status)
  const rows = await r.json()
  if (!Array.isArray(rows)) throw new Error('swcb format')
  const here = rows.filter((x) => tw(x.County) === p.county && tw(x.Town) === p.town && /^[yr]$/i.test(x.AlertLevel || ''))
  const out = []
  for (const type of ['D', 'L']) for (const lv of ['r', 'y']) {
    const g = here.filter((x) => x.AlertType === type && String(x.AlertLevel).toLowerCase() === lv)
    if (!g.length) continue
    const level = lv === 'r' ? 'red' : 'yellow', inVillage = g.some((x) => tw(x.Vill) === p.village)
    const what = type === 'D' ? 'debris-flow' : 'large-scale landslide', colour = lv === 'r' ? 'red' : 'yellow'
    out.push({ id: `swcb-${type}${lv}-${p.county}${p.town}`, source: 'Soil and Water Conservation Bureau, Taiwan', level, severity: COLOUR[level], title: `Taiwan ${what} ${colour} alert`,
      text: `${g.length} ${what === 'debris-flow' ? 'debris-flow stream' : 'landslide area'}${g.length > 1 ? 's' : ''} in ${p.county}${p.town} ${g.length > 1 ? 'are' : 'is'} under a ${colour} alert${inVillage ? ', including your village (' + p.village + ')' : ''}. Follow the evacuation instructions of your local government.`,
      area: p.county + p.town, from: g.map((x) => x.LastUpdateDate).filter(Boolean).sort().pop() || null, until: null, language: 'en', url: 'https://246.swcb.gov.tw/' })
  }
  return out
}
async function taiwan(lat, lon, now, req) {
  const p = await twPlace(lat, lon)
  if (!p) return null
  // SWCB's server only answered from inside Taiwan when tested: try it only for viewers in Taiwan (their request is served by a Taiwanese edge), so everyone else is not kept waiting for a timeout.
  const [a, b] = await Promise.allSettled([ncdr(p, lat, lon, now), req?.cf?.country === 'TW' ? swcb(p) : Promise.resolve([])])
  const extra = b.status === 'fulfilled' ? b.value : []
  if (a.status === 'rejected') { if (extra.length) return extra; throw a.reason } // NCDR is the dependable source: without it, do not claim all clear
  return [...a.value, ...extra]
}
// ---- India: NDMA Sachet (the national CAP alert system; JSON of every active alert, no CORS headers) ----
// The place is named with OpenStreetMap's Nominatim (state and district). Lookups are rounded to ~2 km and cached for a week, which keeps well inside Nominatim's usage policy.
const SACHET = 'https://sachet.ndma.gov.in/cap_public_website/FetchAllAlertDetails'
const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse'
const SRI_LANKA = [5.8, 79.4, 9.95, 82.0] // inside India's rough box; the app's home market, so skip it without any lookup
function placeAt(lat, lon, ctx) { // ctx is one request's scratch object: India and Nepal share a single lookup
  const key = lat.toFixed(2) + ',' + lon.toFixed(2)
  ctx.places ??= {}
  return (ctx.places[key] ??= fetch(`${NOMINATIM}?format=jsonv2&zoom=8&addressdetails=1&accept-language=en&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { headers: { 'User-Agent': 'SkyPulse-landslide-lookup (+https://github.com/nipuna05/Weather)' }, cf: { cacheTtl: 604800, cacheEverything: true } })
    .then((r) => { if (!r.ok) throw new Error('nominatim ' + r.status); return r.json() }).then((j) => j.address || {}))
}
async function india(lat, lon, now, req, ctx) {
  if (lat >= SRI_LANKA[0] && lat <= SRI_LANKA[2] && lon >= SRI_LANKA[1] && lon <= SRI_LANKA[3]) return null
  const a = await placeAt(lat, lon, ctx)
  if (a.country_code !== 'in') return null // inside the box but not India (Nepal, Bangladesh, the sea ...)
  const sr = await fetch(SACHET, { cf: { cacheTtl: 120, cacheEverything: true } })
  if (!sr.ok) throw new Error('sachet ' + sr.status)
  const records = await sr.json()
  if (!Array.isArray(records)) throw new Error('sachet format')
  return sachetAlerts(records, { state: a.state, district: a.state_district, county: a.county }, now)
}
// ---- Nepal: BIPAD portal landslide alerts (open API, polygons) ----
const BIPAD = `https://bipadportal.gov.np/api/v1/alert/?hazard=${LANDSLIDE_HAZARD}&limit=50&ordering=-started_on`
async function nepal(lat, lon, now, req, ctx) {
  if ((await placeAt(lat, lon, ctx)).country_code !== 'np') return null // the box also covers northern India and Tibet
  const r = await fetch(BIPAD, { cf: { cacheTtl: 300, cacheEverything: true } })
  if (!r.ok) throw new Error('bipad ' + r.status)
  const d = await r.json()
  if (!Array.isArray(d.results)) throw new Error('bipad format')
  return bipadAlerts(d.results, lat, lon, now)
}
// ---- Bangladesh: BMD CAP alerts (RSS list + one CAP XML each) that mention landslides ----
const BMD_RSS = 'https://cap.bmd.gov.bd/api/cap/rss.xml'
async function bangladesh(lat, lon, now, req, ctx) {
  if ((await placeAt(lat, lon, ctx)).country_code !== 'bd') return null // the box also covers eastern India and Myanmar
  const r = await fetch(BMD_RSS, { cf: { cacheTtl: 300, cacheEverything: true } })
  if (!r.ok) throw new Error('bmd ' + r.status)
  const items = parseBmdRss(await r.text()).slice(0, 6)
  const pa = await placeAt(lat, lon, ctx), place = { names: [pa.state_district, pa.county, pa.city, pa.town, pa.village] } // district level only: the division name would match far too much
  const caps = (await Promise.allSettled(items.map((i) => fetch(i.url, { cf: { cacheTtl: 600, cacheEverything: true } }).then((x) => { if (!x.ok) throw new Error('bmd cap ' + x.status); return x.text() }).then(parseBmdCap)))).map((x) => (x.status === 'fulfilled' ? x.value : undefined))
  if (items.length && caps.every((c) => c === undefined)) throw new Error('bmd caps') // nothing readable: do not claim all clear
  return bmdAlerts(caps.filter(Boolean), lat, lon, now, place)
}
// ---- Pakistan: NDMA weather advisories that name landslide risk by district (PDFs read hourly into landslide-pk.json by a GitHub job) ----
const PK_SNAPSHOT = 'https://raw.githubusercontent.com/nipuna05/Weather/data/landslide-pk.json'
async function pakistan(lat, lon, now, req, ctx) {
  const a = await placeAt(lat, lon, ctx)
  if (a.country_code !== 'pk') return null // the box also covers India, Afghanistan, Iran and the sea
  const r = await fetch(PK_SNAPSHOT, { cf: { cacheTtl: 300, cacheEverything: true } })
  if (!r.ok) throw new Error('pk snapshot ' + r.status) // no file: never claim all clear
  const d = await r.json()
  if (!Array.isArray(d.advisories) || !d.checked) throw new Error('pk snapshot format')
  if (now - Date.parse(d.checked + 'T23:59:59Z') > 3 * 86400e3) throw new Error('pk snapshot is old') // the hourly job has stopped: not an all clear
  return ndmaAlerts(d.advisories, a, now)
}
const CAP_SNAPSHOT = 'https://raw.githubusercontent.com/nipuna05/Weather/data/cap-world.json'
// A feed's `caveat` code is returned in the response; the app shows the matching note next to an empty result (the feed is connected but rarely carries landslide alerts, so "no alert" is weak evidence).
const LANDSLIDE_FEEDS = [
  { id: 'nve', country: 'Norway', box: [57.5, 4, 81.5, 35], run: nve },
  { id: 'hko', country: 'Hong Kong', box: [22.1, 113.8, 22.6, 114.5], run: hko },
  { id: 'jma', country: 'Japan', box: [24, 122.9, 46, 146.5], run: japan },
  { id: 'tw', country: 'Taiwan', box: [21.7, 118, 26.4, 122.3], run: taiwan },
  { id: 'in', country: 'India', box: [6.5, 68, 37.2, 97.5], run: india },
  { id: 'bd', country: 'Bangladesh', box: [20.5, 88, 26.7, 92.8], run: bangladesh, caveat: 'BD' },
  { id: 'pk', country: 'Pakistan', box: [23.5, 60.8, 37.2, 77.9], run: pakistan, caveat: 'PK' },
  { id: 'np', country: 'Nepal', box: [26.3, 80, 30.5, 88.3], run: nepal, caveat: 'NP' },
]

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors(req, env), 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } })
    const u = new URL(req.url), q = u.searchParams
    if (u.pathname === '/landslide') {
      const la = Number(q.get('lat')), lo = Number(q.get('lon'))
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return json({ status: 'bad-request' }, req, env, 0)
      const feeds = LANDSLIDE_FEEDS.filter((f) => la >= f.box[0] && la <= f.box[2] && lo >= f.box[1] && lo <= f.box[3])
      if (!feeds.length) return json({ status: 'outside', covered: [], alerts: [] }, req, env, 3600)
      const ctx = {}
      const res = await Promise.allSettled(feeds.map((f) => f.run(la, lo, Date.now(), req, ctx)))
      const alerts = [], failed = [], covered = [], caveats = []
      res.forEach((r, i) => {
        if (r.status === 'fulfilled') { if (r.value) { covered.push(feeds[i].country); alerts.push(...r.value); if (feeds[i].caveat) caveats.push(feeds[i].caveat) } } // null: inside the box but not in that country
        else { covered.push(feeds[i].country); failed.push(feeds[i].country) }
      })
      if (!covered.length) return json({ status: 'outside', covered: [], alerts: [] }, req, env, 3600)
      return json({ status: failed.length === covered.length ? 'error' : 'ok', covered, failed, caveats, alerts, updated: new Date().toISOString() }, req, env, 180)
    }
    if (u.pathname === '/cap') { // official weather warnings of national CAP feeds (snapshot built every 15 min by scripts/cap-world.mjs), matched to a point
      const la = Number(q.get('lat')), lo = Number(q.get('lon'))
      if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return json({ status: 'bad-request' }, req, env, 0)
      try {
        const r = await fetch(CAP_SNAPSHOT, { cf: { cacheTtl: 300, cacheEverything: true } })
        if (!r.ok) throw new Error('cap snapshot ' + r.status) // no file: never claim all clear
        const d = await r.json(), now = Date.now()
        if (!Array.isArray(d.alerts) || !Array.isArray(d.sources) || !d.generated) throw new Error('cap snapshot format')
        if (now - Date.parse(d.generated) > 2 * 3600e3) throw new Error('cap snapshot is old') // the 15-minute job has stopped: not an all clear
        const country = ((await placeAt(la, lo, {})).country_code || '').toLowerCase() // a failed lookup is an error, not "outside"
        const src = d.sources.filter((s) => s.cc === country && s.ok), failed = d.sources.filter((s) => s.cc === country && !s.ok)
        if (!src.length && !failed.length) return json({ status: 'outside', covered: [], alerts: [], country }, req, env, 3600) // no connected feed for this country
        if (!src.length) throw new Error('feed failed: ' + failed.map((s) => s.country).join(', '))
        const alerts = d.alerts.map((a) => matchAlert(a, la, lo, { country, now })).filter(Boolean).map(({ polygons, circles, references, whole, ...a }) => a)
        return json({ status: 'ok', covered: src.map((s) => s.country), country, alerts, generated: d.generated, updated: new Date().toISOString() }, req, env, 180)
      } catch (e) { return json({ status: 'error', message: String(e.message || e) }, req, env, 0) }
    }
    if (u.pathname === '/metar') { // airport observations around a point, to check fog forecasts against reality
      const la = Number(q.get('lat')), lo = Number(q.get('lon')), rad = Math.min(250, Math.max(20, Number(q.get('r')) || 150))
      if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return json({ status: 'bad-request' }, req, env, 0)
      try {
        const r = await fetch(`https://aviationweather.gov/api/data/metar?bbox=${metarBox(la, lo, rad).join(',')}&format=json&hours=3`, { headers: { 'User-Agent': 'SkyPulse-observations (+https://github.com/nipuna05/Weather)' }, cf: { cacheTtl: 300, cacheEverything: true } })
        if (r.status === 204) return json({ status: 'ok', stations: [], updated: new Date().toISOString() }, req, env, 300) // no station in the box
        if (!r.ok) throw new Error('awc ' + r.status)
        return json({ status: 'ok', stations: metarStations(await r.json()), updated: new Date().toISOString() }, req, env, 300)
      } catch (e) { return json({ status: 'error', message: String(e.message || e) }, req, env, 0) }
    }
    if (u.pathname === '/space') { // rare asteroid / comet flybys (JPL sends no CORS header, so browsers come here)
      const parts = await Promise.allSettled(SPACE_QUERIES.map(async (x) => {
        const r = await fetch(spaceUrl(x), { headers: { 'User-Agent': 'SkyPulse-space (+https://github.com/nipuna05/Weather)' } })
        if (!r.ok) throw new Error('jpl ' + r.status)
        return parseCad(await r.json(), x.kind)
      }))
      if (parts.every((p) => p.status === 'rejected')) return json({ status: 'error', message: 'JPL unavailable' }, req, env, 0)
      return json({ status: parts.some((p) => p.status === 'rejected') ? 'partial' : 'ok', items: mergeSpace(parts.filter((p) => p.status === 'fulfilled').map((p) => p.value)), updated: new Date().toISOString() }, req, env, 1800)
    }
    if (u.pathname === '/volcano') { // Smithsonian/USGS weekly volcano digest (worldwide); a digest, not a live warning
      try {
        const r = await fetch('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { headers: { 'User-Agent': 'SkyPulse-volcano (+https://github.com/nipuna05/Weather)' } })
        if (!r.ok) throw new Error('gvp ' + r.status)
        const xml = new TextDecoder('iso-8859-1').decode(await r.arrayBuffer())
        return json({ status: 'ok', items: parseGvp(xml), issued: (/<pubDate>(.*?)<\/pubDate>/.exec(xml) || [])[1] ?? null, updated: new Date().toISOString() }, req, env, 3600)
      } catch (e) { return json({ status: 'error', message: String(e.message || e) }, req, env, 0) }
    }
    if (u.pathname === '/whereami') {
      // Approximate place of the visitor, from the network location Cloudflare already computes for every request (no third party, nothing stored).
      const c = req.cf || {}, la = Number(c.latitude), lo = Number(c.longitude)
      const body = Number.isFinite(la) && Number.isFinite(lo) ? { status: 'ok', lat: la, lon: lo, city: c.city || null, region: c.region || null, country: c.country || null } : { status: 'unknown' }
      return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', ...cors(req, env) } })
    }
    if (u.pathname === '/lk') {
      try { return json(await sriLanka(), req, env, 300) } catch (e) { return json({ status: 'error', message: String(e.message || e) }, req, env, 0) }
    }
    const lat = Number(q.get('lat')), lon = Number(q.get('lon'))
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return json({ status: 'bad-request' }, req, env, 0)
    const now = Date.now()
    try {
      const reg = await regionAt(lat, lon)
      let countries = reg.country ? [reg.country] : Object.entries(FALLBACK).filter(([, [s, w, n, e]]) => lat >= s && lat <= n && lon >= w && lon <= e).map(([c]) => c)
      if (reg.country === 'UK') countries = ['GB']
      countries = countries.filter((c) => SLUG[c])
      if (!countries.length) return json({ status: 'outside', matched: [], national: [] }, req, env, 3600)
      if (countries.every((c) => c === 'NO')) return json({ status: 'outside', country: 'NO', matched: [], national: [] }, req, env, 3600)
      const matched = [], national = []
      let tooLarge = false
      for (const c of countries.filter((c) => c !== 'NO')) {
        const f = await loadFeed(SLUG[c])
        if (f.tooLarge) { tooLarge = true; continue }
        const r = evaluate(f.warnings, lat, lon, reg.codes, now)
        matched.push(...r.matched); national.push(...r.national)
      }
      return json({ status: tooLarge && !matched.length && !national.length ? 'too-large' : 'ok', country: countries[0], region: reg.names[0] || null, matched, national, updated: new Date(now).toISOString() }, req, env)
    } catch (e) {
      return json({ status: 'error', message: String(e.message || e) }, req, env, 0)
    }
  },
}
