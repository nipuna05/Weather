import { analyseNowcast, fetchNowcast } from './nowcast'
import { fetchOfficial } from './warnings'
import { show } from './notify'
import { t } from '../i18n'

// Web only (the Android app uses the background runner). Remembers what was already sent so nothing is repeated.
const KEY = 'notified'
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const mark = (m, k) => { const now = Date.now(); for (const x in m) if (now - m[x] > 3 * 86400e3) delete m[x]; m[k] = now; localStorage.setItem(KEY, JSON.stringify(m)) }

export async function checkSavedPlaces(places, settings) {
  const memo = seen()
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
