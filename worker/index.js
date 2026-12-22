// SkyPulse MeteoAlarm proxy (Cloudflare Worker).
// MeteoAlarm's public warning feeds send no CORS headers, so browsers cannot read them directly.
// GET /?lat=..&lon=..  ->  { status, country, matched:[...], national:[...], updated }
//   matched  = warnings whose area contains the point (polygon test) or whose MeteoAlarm region code (EMMA_ID) contains it
//   national = warnings for the same country whose area could not be matched to the point (feeds that only give NUTS codes or names)
// Source data: MeteoAlarm (EUMETNET) national feeds. Region lookup: MeteoAlarm EMMA_ID layer hosted by GeoSphere Austria.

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
// Norway: NVE / Varsom landslide warnings (CAP with polygons). Hong Kong: HKO Landslip Warning.
// To add a country: write a function (lat, lon, now) -> alerts[] and register it in LANDSLIDE_FEEDS with its rough bounding box.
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
const LANDSLIDE_FEEDS = [
  { id: 'nve', country: 'Norway', box: [57.5, 4, 81.5, 35], run: nve },
  { id: 'hko', country: 'Hong Kong', box: [22.1, 113.8, 22.6, 114.5], run: hko },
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
      const res = await Promise.allSettled(feeds.map((f) => f.run(la, lo, Date.now())))
      const alerts = [], failed = []
      res.forEach((r, i) => { if (r.status === 'fulfilled') alerts.push(...r.value); else failed.push(feeds[i].country) })
      return json({ status: failed.length === feeds.length ? 'error' : 'ok', covered: feeds.map((f) => f.country), failed, alerts, updated: new Date().toISOString() }, req, env, 180)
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
