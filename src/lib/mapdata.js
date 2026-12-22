import { METEOALARM_URL } from './warnings'
// Everything the map shows. All sources are free and callable straight from the browser.
const ttlCache = new Map()
const cached = (key, ttlMs, fn) => {
  const h = ttlCache.get(key)
  if (h && Date.now() - h.t < ttlMs) return h.p
  const p = fn().catch((e) => { ttlCache.delete(key); throw e })
  ttlCache.set(key, { t: Date.now(), p })
  return p
}
async function j(url, opts) {
  const r = await fetch(url, opts)
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`)
  return r.json()
}

// Rain radar frames (past ~2 h + short nowcast)
export const fetchRadar = () => cached('radar', 120000, async () => {
  const d = await j('https://api.rainviewer.com/public/weather-maps.json')
  const frames = [...(d.radar.past ?? []), ...(d.radar.nowcast ?? [])]
  return { host: d.host, frames: frames.map((f) => ({ time: f.time * 1000, path: f.path })), nowIndex: (d.radar.past?.length ?? 1) - 1 }
})
export const radarUrl = (host, path) => `${host}${path}/256/{z}/{x}/{y}/2/1_1.png`

// Storm tracks, volcanoes, floods, wildfires, dust and haze events (NASA EONET) + UN/EU GDACS alerts
export const fetchEvents = () => cached('events', 300000, async () => {
  const [g, n] = await Promise.allSettled([
    j('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP'),
    j('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=10'),
  ])
  const out = []
  if (g.status === 'fulfilled') for (const f of g.value.features) {
    const p = f.properties
    if (p.iscurrent === 'false' || f.geometry?.type !== 'Point') continue
    out.push({ id: 'g' + p.eventid + p.eventtype, src: 'GDACS', type: p.eventtype, title: p.name, level: p.alertlevel, country: p.country || null, text: p.severitydata?.severitytext, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], url: p.url?.report, time: Date.parse(p.fromdate + 'Z') })
  }
  if (n.status === 'fulfilled') for (const e of n.value.events) {
    const pts = e.geometry.filter((x) => x.type === 'Point')
    if (!pts.length) continue
    const last = pts[pts.length - 1], cat = e.categories[0]?.id
    out.push({ id: e.id, src: 'NASA EONET', type: { severeStorms: 'TC', volcanoes: 'VO', wildfires: 'WF', floods: 'FL', dustHaze: 'DH', landslides: 'LS', drought: 'DR', tempExtremes: 'TE', seaLakeIce: 'IC', snow: 'SN' }[cat] ?? 'OT',
      cat: e.categories[0]?.title, title: e.title, lat: last.coordinates[1], lon: last.coordinates[0], url: e.sources?.[0]?.url ?? e.link, time: Date.parse(last.date),
      track: pts.length > 1 ? pts.map((x) => [x.coordinates[1], x.coordinates[0]]) : null, text: last.magnitudeValue ? `${last.magnitudeValue} ${last.magnitudeUnit ?? ''}` : null })
  }
  return out
})

export const fetchQuakeFeatures = () => cached('quakes', 300000, async () => {
  const d = await j('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson')
  return d.features.map((f) => ({ id: f.id, mag: f.properties.mag, place: f.properties.place, time: f.properties.time, url: f.properties.url, tsunami: f.properties.tsunami === 1, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2] }))
})

// Official warning polygons: tornado / severe thunderstorm / hurricane / flood (US NWS) and all active Canadian alerts (ECCC)
export const fetchWarningAreas = () => cached('areas', 120000, async () => {
  const [u, c] = await Promise.allSettled([
    j('https://api.weather.gov/alerts/active?status=actual&event=' + encodeURIComponent('Tornado Warning,Tornado Watch,Severe Thunderstorm Warning,Hurricane Warning,Hurricane Watch,Tropical Storm Warning,Flash Flood Warning,Dense Fog Advisory'), { headers: { Accept: 'application/geo+json' } }),
    j('https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=300'),
  ])
  const out = []
  if (u.status === 'fulfilled') for (const f of u.value.features) if (f.geometry) out.push({ id: f.id, src: 'US National Weather Service', event: f.properties.event, text: f.properties.headline, until: f.properties.ends || f.properties.expires, geometry: f.geometry })
  if (c.status === 'fulfilled') for (const f of c.value.features) {
    const p = f.properties
    if (p.status_en === 'ended' || !f.geometry || !['warning', 'watch'].includes(p.alert_type)) continue
    out.push({ id: f.id, src: 'Environment Canada', event: p.alert_name_en, text: (p.alert_text_en || '').split('\n\n')[0], until: p.event_end_datetime, geometry: f.geometry, colour: p.risk_colour_en })
  }
  return { areas: out, ok: { nws: u.status === 'fulfilled', eccc: c.status === 'fulfilled' } }
})

// ---- fog / mist / haze grids: where it is now and where it is going (hourly, 48 h) ----
export function gridPoints(b, n = 7) {
  const pts = []
  const south = Math.max(-80, b.south), north = Math.min(80, b.north)
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const lon = b.west + ((b.east - b.west) * (k + 0.5)) / n
    pts.push({ lat: +(south + ((north - south) * (i + 0.5)) / n).toFixed(2), lon: +(((((lon + 180) % 360) + 360) % 360) - 180).toFixed(2) }) // wrap into -180..180
  }
  return pts
}
const key = (pts) => pts.map((p) => p.lat + ',' + p.lon).join(';')
const multi = (d, pts) => (Array.isArray(d) ? d : [d]).map((x, i) => ({ ...pts[i], h: x.hourly }))

// Visibility in metres + humidity + weather code. Hours are UTC, starting at 00:00 UTC today.
export const fetchFogGrid = (pts) => cached('fog:' + key(pts), 600000, async () => {
  const d = await j(`https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p.lat).join(',')}&longitude=${pts.map((p) => p.lon).join(',')}&hourly=visibility,relative_humidity_2m,weather_code&timezone=GMT&forecast_days=2`)
  return multi(d, pts)
})
// PM2.5 / dust / US AQI from the CAMS atmosphere model
export const fetchHazeGrid = (pts) => cached('haze:' + key(pts), 600000, async () => {
  const d = await j(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${pts.map((p) => p.lat).join(',')}&longitude=${pts.map((p) => p.lon).join(',')}&hourly=pm2_5,dust,us_aqi&timezone=GMT&forecast_days=2`)
  return multi(d, pts)
})
export const utcHourIndex = (offsetH = 0) => { const n = new Date(); return n.getUTCHours() + offsetH }

// Visibility classes (metres): the WMO/aviation convention is fog < 1 km, mist 1-5 km.
export const fogClass = (vis, rh, code) => {
  if (vis == null) return null
  if (code === 45 || code === 48) return { id: 'fog', color: '#8b5cf6', km: vis / 1000 }
  if (code >= 51) return null // rain/snow/thunder also cut visibility, but that is precipitation, not fog or mist
  if (vis < 1000) return { id: 'fog', color: '#8b5cf6', km: vis / 1000 }
  if (vis < 2000) return { id: 'fog2', color: '#a78bfa', km: vis / 1000 }
  if (vis < 5000 && (rh == null || rh >= 80)) return { id: 'mist', color: '#38bdf8', km: vis / 1000 }
  return null
}
export const aqiClass = (aqi) => (aqi == null ? null : aqi > 200 ? { id: 'vbad', color: '#7e0023' } : aqi > 150 ? { id: 'bad', color: '#ef4444' } : aqi > 100 ? { id: 'sens', color: '#f59e0b' } : aqi > 50 ? { id: 'mod', color: '#facc15' } : null)

// Life-threatening storm warnings (US National Weather Service). Other countries' storms arrive through GDACS / EONET.
export const NWS_STORM_EVENTS = ['Tornado Warning', 'Extreme Wind Warning', 'Hurricane Warning', 'Typhoon Warning', 'Storm Surge Warning']
const centroid = (g) => {
  const ring = g?.type === 'Polygon' ? g.coordinates?.[0] : g?.type === 'MultiPolygon' ? g.coordinates?.[0]?.[0] : null
  if (!ring?.length) return null
  return { lat: ring.reduce((a, p) => a + p[1], 0) / ring.length, lon: ring.reduce((a, p) => a + p[0], 0) / ring.length }
}
export const fetchStormAlerts = () => cached('nws-storm', 180000, async () => {
  const d = await j('https://api.weather.gov/alerts/active?event=' + NWS_STORM_EVENTS.map(encodeURIComponent).join(','))
  return (d.features ?? []).map((f) => ({ id: f.properties.id, event: f.properties.event, area: f.properties.areaDesc, sent: Date.parse(f.properties.sent), expires: Date.parse(f.properties.expires), ...(centroid(f.geometry) ?? { lat: null, lon: null }) }))
})

// Rare asteroid / comet flybys (NASA/JPL through the Worker, because JPL sends no CORS header). [] when no proxy is set up.
export const fetchSpace = () => cached('space', 1800000, async () => {
  if (!METEOALARM_URL) return []
  return (await j(`${METEOALARM_URL}/space`)).items ?? []
})
