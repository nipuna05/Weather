import { analyseNowcast, fetchNowcast } from './nowcast'
import { consensus } from './nearbyCore'
import { MODELS, splitModels } from './nearby'
import { fetchOfficial } from './warnings'
import { fetchRivers } from './rivers'
import { nearbyRivers } from './notify'
import { fetchLandslideModel, fetchNbro, fetchOfficialLandslides, NBRO_SEVERITY, nbroActive, nbroDistrict } from './landslide'
import { districtOf } from '../data/lkdistricts'
import { inSriLanka, localCity } from './rivers'
import { show } from './notify'
import { majorNotices } from './major'
import { fetchEvents, fetchQuakeFeatures } from './mapdata'
import { fetchVolcanoAlerts } from './volcano'
import { districtName, t } from '../i18n'

// Web only (the Android app uses the background runner). Remembers what was already sent so nothing is repeated.
const KEY = 'notified'
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const mark = (m, k) => { const now = Date.now(); for (const x in m) if (now - m[x] > 3 * 86400e3) delete m[x]; m[k] = now; localStorage.setItem(KEY, JSON.stringify(m)) }

export async function checkSavedPlaces(places, settings) {
  const memo = seen()
  if (settings.slide) {
    let nbro = null
    if (places.some((p) => inSriLanka(p.lat, p.lon))) { try { nbro = await fetchNbro() } catch { /* try again next time */ } }
    for (const p of places) {
      try {
        const dist = inSriLanka(p.lat, p.lon) ? districtOf(p) : null
        const d = nbro && nbroActive(nbro.latest) && dist ? nbroDistrict(nbro.latest, dist.name) : null
        if (d && NBRO_SEVERITY[d.level] !== 'watch') {
          const k = `slide:${p.id}:${nbro.latest.messageId}:${d.level}`
          if (!memo[k]) { mark(memo, k); await show(t('ls.ntfTitle', { place: localCity(p) }), t('ls.ntfBody', { lvl: t('ls.' + d.level), d: districtName(dist.name) }), k) }
        }
        const off = await fetchOfficialLandslides(p.lat, p.lon).catch(() => null)
        for (const a of off?.alerts ?? []) {
          const k3 = `slideo:${p.id}:${a.id}`
          if (a.level !== 'yellow' && !memo[k3]) { mark(memo, k3); await show(t('ls.ntfTitle', { place: localCity(p) }), `${a.title} - ${a.area || ''}`.slice(0, 200), k3) }
        }
        const m = await fetchLandslideModel(p.lat, p.lon)
        const k2 = 'slidem:' + p.id
        if (m && m.level === 'high' && !(memo[k2] && Date.now() - memo[k2] < 12 * 3600e3)) { mark(memo, k2); await show(t('ls.ntfTitle', { place: localCity(p) }), t('ls.ntfModelBody'), k2) }
      } catch { /* try again next time */ }
    }
  }
  const near = settings.river ? nearbyRivers(places) : []
  if (near.length) {
    try {
      for (const r of (await fetchRivers(near)).filter((x) => x.ok && (x.level === 'flood' || x.level === 'severe'))) {
        const k = 'river:' + r.id + ':' + r.peakDate
        if (memo[k]) continue
        mark(memo, k)
        await show(t('ntf.riverTitle', { river: r.river, place: r.place }), t('ntf.riverBody', { peak: Math.round(r.peak), date: r.peakDate }), k)
      }
    } catch { /* try again next time */ }
  }
  if (settings.warn && places.length) {
    // major events near a saved place: strong earthquakes / tsunami flag, official volcano Watch/Warning, red/orange cyclones and volcanoes (GDACS)
    try {
      const [quakes, events, vo] = await Promise.all([fetchQuakeFeatures().catch(() => []), fetchEvents().catch(() => []), fetchVolcanoAlerts().catch(() => ({ items: [] }))])
      for (const n of majorNotices(places, { quakes, events, volcanoes: vo.items })) {
        if (memo[n.key]) continue
        mark(memo, n.key)
        const m = n.kind === 'quake' ? [t('ntf.quakeTitle', { place: localCity(n), mag: n.mag.toFixed(1) }), t(n.tsunami ? 'ntf.quakeBodyT' : 'ntf.quakeBody', { where: n.where, d: n.d })]
          : n.kind === 'volcano' ? [t('ntf.volcTitle', { place: localCity(n), name: n.name }), t('ntf.volcBody', { lvl: n.level, d: n.d })]
          : [t('ntf.tcTitle', { place: localCity(n), name: n.name }), t('ntf.tcBody', { lvl: n.level, d: n.d })]
        await show(m[0], m[1], n.key)
      }
    } catch { /* try again next time */ }
  }
  for (const p of places) {
    if (settings.rain) {
      try {
        const a = analyseNowcast(await fetchNowcast(p.lat, p.lon))
        const k = 'rain:' + p.id
        if (a.state === 'soon' && a.min <= 60 && !(memo[k] && Date.now() - memo[k] < 3 * 3600e3)) {
          mark(memo, k)
          await show(t('ntf.rainTitle', { place: localCity(p) }), t('ntf.rainBody', { min: a.min, level: t('nc.' + a.level) }), k)
        }
      } catch { /* try again next time */ }
    }
    if (settings.warn) {
      // dense fog soon: estimated from the forecast (visibility under 500 m for 2+ hours in the next 12) and only when at least 2 weather models agree; at most one notice per 12 h
      try {
        const k = 'fog:' + p.id
        if (!(memo[k] && Date.now() - memo[k] < 12 * 3600e3)) {
          const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=visibility,relative_humidity_2m,weather_code,precipitation,wind_gusts_10m&models=${MODELS.join(',')}&forecast_days=2&timezone=auto`)).json()
          const f = consensus([{ name: p.city, lat: p.lat, lon: p.lon, d: 0 }], splitModels([d])).find((x) => x.hazard === 'fog' && x.confirmed && x.severity !== 'watch' && x.from - Date.now() <= 12 * 3600e3)
          if (f) { mark(memo, k); await show(t('ntf.fogTitle', { place: localCity(p) }), t('ntf.fogBody', { v: f.val, from: new Date(Math.max(f.from, Date.now())).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }), k) }
        }
      } catch { /* try again next time */ }
      try {
        const { alerts } = await fetchOfficial(p.lat, p.lon)
        for (const w of alerts) {
          const k = `warn:${p.id}:${w.id}`
          if (w.broad || !['warning', 'extreme'].includes(w.severity) || memo[k]) continue
          mark(memo, k)
          await show(t('ntf.warnTitle', { place: localCity(p), title: w.title }), (w.text || w.area || '').slice(0, 200), k)
        }
      } catch { /* try again next time */ }
    }
  }
}
