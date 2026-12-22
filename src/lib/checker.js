import { analyseNowcast, fetchNowcast } from './nowcast'
import { fetchOfficial } from './warnings'
import { fetchRivers } from './rivers'
import { nearbyRivers } from './notify'
import { fetchLandslideModel, fetchNbro, fetchOfficialLandslides, NBRO_SEVERITY, nbroActive, nbroDistrict } from './landslide'
import { districtOf } from '../data/lkdistricts'
import { inSriLanka } from './rivers'
import { show } from './notify'
import { t } from '../i18n'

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
          if (!memo[k]) { mark(memo, k); await show(t('ls.ntfTitle', { place: p.city }), t('ls.ntfBody', { lvl: t('ls.' + d.level), d: dist.name }), k) }
        }
        const off = await fetchOfficialLandslides(p.lat, p.lon).catch(() => null)
        for (const a of off?.alerts ?? []) {
          const k3 = `slideo:${p.id}:${a.id}`
          if (a.level !== 'yellow' && !memo[k3]) { mark(memo, k3); await show(t('ls.ntfTitle', { place: p.city }), `${a.title} - ${a.area || ''}`.slice(0, 200), k3) }
        }
        const m = await fetchLandslideModel(p.lat, p.lon)
        const k2 = 'slidem:' + p.id
        if (m && m.level === 'high' && !(memo[k2] && Date.now() - memo[k2] < 12 * 3600e3)) { mark(memo, k2); await show(t('ls.ntfTitle', { place: p.city }), t('ls.ntfModelBody'), k2) }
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
  for (const p of places) {
    if (settings.rain) {
      try {
        const a = analyseNowcast(await fetchNowcast(p.lat, p.lon))
        const k = 'rain:' + p.id
        if (a.state === 'soon' && a.min <= 60 && !(memo[k] && Date.now() - memo[k] < 3 * 3600e3)) {
          mark(memo, k)
          await show(t('ntf.rainTitle', { place: p.city }), t('ntf.rainBody', { min: a.min, level: t('nc.' + a.level) }), k)
        }
      } catch { /* try again next time */ }
    }
    if (settings.warn) {
      try {
        const { alerts } = await fetchOfficial(p.lat, p.lon)
        for (const w of alerts) {
          const k = `warn:${p.id}:${w.id}`
          if (w.broad || !['warning', 'extreme'].includes(w.severity) || memo[k]) continue
          mark(memo, k)
          await show(t('ntf.warnTitle', { place: p.city, title: w.title }), (w.text || w.area || '').slice(0, 200), k)
        }
      } catch { /* try again next time */ }
    }
  }
}
