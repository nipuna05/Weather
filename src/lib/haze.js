import { analyseHaze, upwindPoints } from './hazeCore'

const cache = new Map()
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u.split('?')[0]); return r.json() }
const arr = (d) => (Array.isArray(d) ? d : [d])
const times = (h) => h.time.map((x) => Date.parse(x + 'Z'))

// Hazy air expected at a place within 5 days (as a date range), or null. Two steps: the local forecast finds when; the wind AT THAT TIME decides which way is "upwind"
// (150 and 300 km), and the air there is looked up as context. Never throws.
export function fetchHaze(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2), hit = cache.get(key)
  if (hit && Date.now() - hit.t < 600000) return hit.p
  const p = (async () => {
    try {
      const [f, a0] = await Promise.all([
        get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=visibility,wind_speed_10m,wind_direction_10m&timezone=GMT&forecast_days=5`),
        get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm2_5&timezone=GMT&forecast_days=5`),
      ])
      const ft = times(f.hourly), t0 = times(a0.hourly), vis = t0.map((t) => { const k = ft.indexOf(t); return k < 0 ? null : f.hourly.visibility[k] })
      const local = { time: t0, pm: a0.hourly.pm2_5, vis }
      const first = analyseHaze(local, [], null)
      if (!first) return null
      const k = ft.findIndex((x) => x >= first.peakAt - 1800e3), fromDeg = k >= 0 && f.hourly.wind_speed_10m[k] >= 5 ? f.hourly.wind_direction_10m[k] : null // wind when the peak arrives
      if (fromDeg == null) return first
      const pts = upwindPoints(lat, lon, fromDeg)
      const a = arr(await get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${pts.map((x) => x.lat).join(',')}&longitude=${pts.map((x) => x.lon).join(',')}&hourly=pm2_5&timezone=GMT&forecast_days=5`))
      return analyseHaze(local, a.map((x, i) => ({ km: pts[i].km, lat: pts[i].lat, lon: pts[i].lon, time: times(x.hourly), pm: x.hourly.pm2_5 })), fromDeg, Date.now(), first.peakAt)
    } catch { return null }
  })()
  cache.set(key, { t: Date.now(), p })
  return p
}
