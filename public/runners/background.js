// Runs headless inside the Android app (Capacitor Background Runner): no DOM, no imports, no state between calls.
// Checks the saved places for "rain soon", dense fog soon (estimated), official warnings (US NWS, Europe via the MeteoAlarm proxy) and major events
// nearby (strong earthquakes, official volcano alerts, red/orange cyclones) and posts a notification.
// Limits: Canada and Norway warnings are not checked here; Android decides when this runs (about every 15-30 min, less on low battery).

const WET = 0.1
const lvl = (mm) => (mm < 0.63 ? 'light' : mm < 1.9 ? 'moderate' : 'heavy')
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''))
const load = (k, d) => { try { const r = CapacitorKV.get(k); return r && r.value ? JSON.parse(r.value) : d } catch (e) { return d } }
const save = (k, v) => CapacitorKV.set(k, JSON.stringify(v))
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }
const notify = (key, title, body) => CapacitorNotifications.schedule([{ id: hash(key), title, body, scheduleAt: new Date(Date.now() + 1000) }])

async function rainSoon(p, cfg, memo) {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&timezone=auto&minutely_15=precipitation&forecast_minutely_15=8&past_minutely_15=4`)
  const d = await r.json(), m = d.minutely_15, off = d.utc_offset_seconds * 1000, now = Date.now()
  const slots = m.time.map((t, i) => ({ end: Date.parse(t + 'Z') - off, mm: m.precipitation[i] || 0 }))
  const cur = slots.find((s) => s.end - 900000 <= now && now < s.end)
  if (cur && cur.mm >= WET) return // already raining: nothing to announce
  const wet = slots.find((s) => s.end > now && s.mm >= WET)
  if (!wet) return
  const min = Math.max(0, Math.round((wet.end - 900000 - now) / 300000) * 5)
  const k = 'rain:' + p.id
  if (min > 60 || (memo[k] && now - memo[k] < 3 * 3600e3)) return
  memo[k] = now
  const level = cfg.strings[lvl(wet.mm)]
  notify(k + now, fill(cfg.strings.rainTitle, { place: p.city }), fill(cfg.strings.rainBody, { min, level }))
}

async function warnings(p, cfg, memo) {
  const found = []
  if (p.lat > 17 && p.lat < 72 && p.lon > -180 && p.lon < -64) { // United States (NWS)
    try {
      const r = await fetch(`https://api.weather.gov/alerts/active?point=${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, { headers: { Accept: 'application/geo+json' } })
      if (r.ok) for (const f of (await r.json()).features) if (['Extreme', 'Severe'].includes(f.properties.severity)) found.push({ id: f.id, title: f.properties.event, text: f.properties.headline })
    } catch (e) { /* skip */ }
  }
  if (cfg.proxy && p.lat > 34 && p.lat < 72 && p.lon > -25 && p.lon < 45) { // Europe (MeteoAlarm proxy)
    try {
      const r = await fetch(`${cfg.proxy}/?lat=${p.lat.toFixed(3)}&lon=${p.lon.toFixed(3)}`)
      const d = await r.json()
      if (d.status === 'ok') for (const w of d.matched) if (w.severity !== 'watch') found.push({ id: w.id, title: w.title, text: w.text })
    } catch (e) { /* skip */ }
  }
  for (const w of found) {
    const k = 'warn:' + p.id + ':' + w.id
    if (memo[k]) continue
    memo[k] = Date.now()
    notify(k, fill(cfg.strings.warnTitle, { place: p.city, title: w.title }), String(w.text || '').slice(0, 200))
  }
}

// Dense fog soon (estimated from the forecast, not an agency warning). Verified before notifying: BOTH independent models (DWD ICON and NOAA GFS)
// must show at least 2 hours in a row in the next 12 with visibility under 500 m in humid air; one model alone never notifies.
async function fog(p, cfg, memo) {
  const k = 'fog:' + p.id, now = Date.now()
  if (memo[k] && now - memo[k] < 12 * 3600e3) return
  const M = ['icon_global', 'gfs_global']
  const d = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon + '&hourly=visibility,relative_humidity_2m,weather_code&models=' + M.join(',') + '&forecast_days=2&timezone=GMT')).json()
  const t = d.hourly.time.map((x) => Date.parse(x + 'Z'))
  const runs = M.map((m) => {
    const vis = d.hourly['visibility_' + m], rh = d.hourly['relative_humidity_2m_' + m], code = d.hourly['weather_code_' + m]
    if (!vis) return null
    const foggy = (i) => { const v = vis[i], c = code ? code[i] : null; if (v == null || v >= 500 || (c >= 51 && c !== 45 && c !== 48)) return false; return c === 45 || c === 48 || (rh && rh[i] != null && rh[i] >= 85) }
    let run = []
    for (let i = 0; i < t.length; i++) {
      if (t[i] + 3600e3 <= now || t[i] > now + 12 * 3600e3) continue
      if (foggy(i)) { run.push(i); if (run.length >= 2) return { from: t[run[0]], v: Math.max(...run.map((j) => vis[j])) } } else run = []
    }
    return null
  })
  if (runs.some((r) => !r)) return // both models must agree
  const v = Math.round(Math.max(...runs.map((r) => r.v)) / 10) * 10 // the less severe of the two
  memo[k] = now
  notify(k + now, fill(cfg.strings.fogTitle, { place: p.city }), fill(cfg.strings.fogBody, { v, from: new Date(Math.min(...runs.map((r) => r.from))).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }))
}

// Major events near a saved place (same rules as src/lib/major.js, which cannot be imported here): earthquake M5.5+ within 300 km, M5.0+ within 100 km or a tsunami
// flag within 500 km (last 12 h); official volcano alert Watch/Warning (USGS) or level 3+ (GeoNet) within 300 km; red/orange GDACS cyclone within 600 km, red/orange volcano within 300 km.
const apart = (a, b, c, d) => { const R = Math.PI / 180; return 12742 * Math.asin(Math.sqrt(Math.sin(((c - a) * R) / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2)) }
async function getJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return r.json() }
async function major(cfg, memo) {
  const now = Date.now()
  const [qk, usgs, geo, gd] = await Promise.allSettled([getJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson'), getJson('https://volcanoes.usgs.gov/vsc/api/volcanoApi/elevated'), getJson('https://api.geonet.org.nz/volcano/val'), getJson('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP')])
  const vol = []
  if (usgs.status === 'fulfilled') for (const v of usgs.value) { const sev = { WARNING: 3, WATCH: 2 }[String(v.alertLevel).toUpperCase()]; if (sev) vol.push({ id: 'usgs:' + v.volcanoCd + ':' + v.alertLevel, name: v.vName, level: v.alertLevel + ' · ' + v.colorCode, lat: Number(v.lat), lon: Number(v.long) }) }
  if (geo.status === 'fulfilled') for (const f of geo.value.features || []) { const l = Number(f.properties.level); if (l >= 3) vol.push({ id: 'geonet:' + f.properties.volcanoID + ':' + l, name: f.properties.volcanoTitle, level: 'Level ' + l + ' · ' + f.properties.acc, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }) }
  const ev = []
  if (gd.status === 'fulfilled') for (const f of gd.value.features || []) { const p = f.properties; if (p.iscurrent !== 'false' && f.geometry && f.geometry.type === 'Point' && (p.alertlevel === 'Red' || p.alertlevel === 'Orange') && (p.eventtype === 'TC' || p.eventtype === 'VO')) ev.push({ id: 'g' + p.eventid + p.eventtype, type: p.eventtype, level: p.alertlevel, title: p.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }) }
  const send = (k, title, body) => { if (memo[k]) return; memo[k] = now; notify(k, title, body) }
  for (const p of cfg.places) {
    if (qk.status === 'fulfilled') for (const f of qk.value.features) {
      const q = f.properties, c = f.geometry.coordinates
      if (now - q.time > 12 * 3600e3 || now < q.time - 600e3) continue
      const d = Math.round(apart(p.lat, p.lon, c[1], c[0]))
      if ((q.mag >= 5.5 && d <= 300) || (q.mag >= 5 && d <= 100) || (q.tsunami === 1 && d <= 500)) send('quake:' + p.id + ':' + f.id, fill(cfg.strings.quakeTitle, { place: p.city, mag: Number(q.mag).toFixed(1) }), fill(q.tsunami === 1 ? cfg.strings.quakeBodyT : cfg.strings.quakeBody, { where: q.place, d }))
    }
    for (const v of vol) { const d = Math.round(apart(p.lat, p.lon, v.lat, v.lon)); if (d <= 300) send('volc:' + p.id + ':' + v.id, fill(cfg.strings.volcTitle, { place: p.city, name: v.name }), fill(cfg.strings.volcBody, { lvl: v.level, d })) }
    for (const e of ev) {
      const d = Math.round(apart(p.lat, p.lon, e.lat, e.lon))
      if (e.type === 'TC' && d <= 600) send('tc:' + p.id + ':' + e.id + ':' + e.level, fill(cfg.strings.tcTitle, { place: p.city, name: e.title }), fill(cfg.strings.tcBody, { lvl: e.level, d }))
      if (e.type === 'VO' && d <= 300) send('volc:' + p.id + ':' + e.id + ':' + e.level, fill(cfg.strings.volcTitle, { place: p.city, name: e.title }), fill(cfg.strings.volcBody, { lvl: e.level, d }))
    }
  }
}

// River flood risk (Sri Lanka): GloFAS model flow via Open-Meteo, compared with each river's 1-in-5 / 1-in-20 year flow.
async function rivers(cfg, memo) {
  const list = cfg.rivers || []
  if (!list.length) return
  const r = await fetch('https://flood-api.open-meteo.com/v1/flood?latitude=' + list.map((x) => x.lat).join(',') + '&longitude=' + list.map((x) => x.lon).join(',') + '&daily=river_discharge&forecast_days=7')
  const d = await r.json(), arr = Array.isArray(d) ? d : [d]
  list.forEach((rv, i) => {
    const q = arr[i].daily.river_discharge, t = arr[i].daily.time
    let pk = -1
    q.forEach((v, k) => { if (v != null && (pk < 0 || v > q[pk])) pk = k })
    if (pk < 0 || q[pk] < rv.t5) return
    const k = 'river:' + rv.id + ':' + t[pk]
    if (memo[k]) return
    memo[k] = Date.now()
    notify(k, fill(cfg.strings.riverTitle, { river: rv.river, place: rv.place }), fill(cfg.strings.riverBody, { peak: Math.round(q[pk]), date: t[pk] }))
  })
}

// Landslides: (1) Sri Lanka, official NBRO district warnings parsed into JSON by a scheduled GitHub workflow;
// (2) worldwide, heavy rain on steep ground (Caine 1980 rain threshold). Only amber/red official levels and "high" model risk notify.
const caine = (D) => 14.82 * Math.pow(D, 0.61)
async function landslides(cfg, memo) {
  let nbro = null
  if (cfg.nbro && cfg.places.some((p) => p.district)) { try { nbro = (await (await fetch(cfg.nbro)).json()).latest } catch (e) { /* skip */ } }
  const now = Date.now()
  for (const p of cfg.places) {
    if (nbro && p.district && Date.parse(nbro.validTo) > now) {
      const d = (nbro.districts || []).find((x) => x.district.toLowerCase() === p.district.toLowerCase())
      const lvl = d ? (d.levels.red.length ? 'red' : d.levels.amber.length ? 'amber' : null) : null
      const k = 'slide:' + p.id + ':' + nbro.messageId + ':' + lvl
      if (lvl && !memo[k]) {
        memo[k] = now
        notify(k, fill(cfg.strings.slideTitle, { place: p.city }), fill(cfg.strings.slideBody, { lvl: lvl === 'red' ? cfg.strings.lvlRed : cfg.strings.lvlAmber, d: p.district }))
      }
    }
    if (cfg.proxy) { // official national warnings (Norway, Hong Kong, Japan, Taiwan, India, Nepal) through the proxy
      try {
        const o = await (await fetch(cfg.proxy + '/landslide?lat=' + p.lat.toFixed(3) + '&lon=' + p.lon.toFixed(3))).json()
        for (const a of (o.alerts || [])) {
          const k = 'slideo:' + p.id + ':' + a.id
          if (a.level === 'yellow' || memo[k]) continue
          memo[k] = now
          notify(k, fill(cfg.strings.slideTitle, { place: p.city }), String(a.title + ' - ' + (a.area || '')).slice(0, 200))
        }
      } catch (e) { /* skip */ }
    }
    if (p.relief != null && p.relief >= 350) {
      const k = 'slidem:' + p.id
      if (memo[k] && now - memo[k] < 12 * 3600e3) continue
      try {
        const d = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon + '&hourly=precipitation&past_days=3&forecast_days=2&timezone=GMT')).json()
        const mm = d.hourly.precipitation.map((v) => v || 0), t = d.hourly.time.map((x) => Date.parse(x + 'Z') + 3600e3)
        const i0 = t.findIndex((x) => x >= now)
        let best = 0
        for (let i = i0; i < Math.min(mm.length, i0 + 24); i++) for (const D of [6, 12, 24, 48, 72]) {
          let s = 0; for (let j = Math.max(0, i - D + 1); j <= i; j++) s += mm[j]
          best = Math.max(best, s / caine(D))
        }
        if (best >= 1.6) { memo[k] = now; notify(k, fill(cfg.strings.slideTitle, { place: p.city }), cfg.strings.slideModelBody) }
      } catch (e) { /* skip */ }
    }
  }
}

addEventListener('syncPlaces', (resolve, reject, args) => {
  try { save('cfg', args); resolve() } catch (e) { reject(e) }
})

addEventListener('checkAlerts', async (resolve, reject) => {
  try {
    const cfg = load('cfg', null)
    if (!cfg || !cfg.settings || !cfg.settings.on) return resolve()
    const memo = load('notified', {})
    const now = Date.now()
    for (const k in memo) if (now - memo[k] > 3 * 86400e3) delete memo[k]
    if (cfg.settings.slide) { try { await landslides(cfg, memo) } catch (e) { /* next run */ } }
    if (cfg.settings.river) { try { await rivers(cfg, memo) } catch (e) { /* next run */ } }
    if (cfg.settings.warn) { try { await major(cfg, memo) } catch (e) { /* next run */ } }
    for (const p of cfg.places) {
      if (cfg.settings.rain) { try { await rainSoon(p, cfg, memo) } catch (e) { /* next run */ } }
      if (cfg.settings.warn) { try { await warnings(p, cfg, memo) } catch (e) { /* next run */ } try { await fog(p, cfg, memo) } catch (e) { /* next run */ } }
    }
    save('notified', memo)
    resolve()
  } catch (e) { reject(e) }
})

addEventListener('testNotification', (resolve, reject) => {
  try { const cfg = load('cfg', null); CapacitorNotifications.schedule([{ id: 7, title: cfg ? cfg.strings.testTitle : 'SkyPulse', body: cfg ? cfg.strings.testBody : 'Alerts are working.', scheduleAt: new Date(Date.now() + 1000) }]); resolve() } catch (e) { reject(e) }
})
