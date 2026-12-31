import { RIVERS } from '../data/rivers'
import { km } from './api'
import { cityName } from '../i18n'

// River flow outlook from GloFAS (Copernicus flood model) via Open-Meteo. It is a model, not an official gauge reading.
const FLOOD = 'https://flood-api.open-meteo.com/v1/flood'
export const inSriLanka = (lat, lon) => lat > 5.6 && lat < 10.1 && lon > 79.3 && lon < 82.2
// the place's name as shown to the user: Sinhala/Tamil spelling for Sri Lankan places when that language is on (used where only a saved place's coordinates are known)
export const localCity = (p) => (p.lat != null && inSriLanka(p.lat, p.lon) ? cityName(p.city, 'Sri Lanka') : p.city)
export const riversNear = (lat, lon, radius = 60) => RIVERS.map((r) => ({ ...r, d: km(lat, lon, r.lat, r.lon) })).filter((r) => r.d <= radius).sort((a, b) => a.d - b.d)
const LEVELS = ['normal', 'high', 'flood', 'severe']
export const SEVERITY = { high: 'watch', flood: 'warning', severe: 'extreme' }

export const levelFor = (r, peak) => (peak >= r.t20 ? 'severe' : peak >= r.t5 ? 'flood' : peak >= r.t2 ? 'high' : 'normal')

export async function fetchRivers(list = RIVERS) {
  const q = new URLSearchParams({ latitude: list.map((r) => r.lat).join(','), longitude: list.map((r) => r.lon).join(','), daily: 'river_discharge', past_days: 3, forecast_days: 10 })
  const r = await fetch(`${FLOOD}?${q}`)
  if (!r.ok) throw new Error('river flow ' + r.status)
  const d = await r.json()
  const arr = Array.isArray(d) ? d : [d]
  const today = new Date().toISOString().slice(0, 10)
  return list.map((rv, i) => {
    const t = arr[i].daily.time, v = arr[i].daily.river_discharge
    const ti = Math.max(0, t.findIndex((x) => x >= today)), cur = v[ti]
    const fut = v.slice(ti).map((x, k) => ({ date: t[ti + k], q: x })).filter((x) => x.q != null)
    if (cur == null || !fut.length) return { ...rv, ok: false }
    const peak = fut.reduce((m, x) => (x.q > m.q ? x : m), fut[0])
    const prev = v[Math.max(0, ti - 2)] ?? cur
    return { ...rv, ok: true, now: cur, peak: peak.q, peakDate: peak.date, level: levelFor(rv, peak.q), nowLevel: levelFor(rv, cur), trend: cur > prev * 1.1 ? 'rising' : cur < prev * 0.9 ? 'falling' : 'steady', series: v.slice(Math.max(0, ti - 3), ti + 10) }
  })
}
export { LEVELS }
