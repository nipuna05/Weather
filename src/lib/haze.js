import { analyseHaze, upwindPoints } from './hazeCore'

const cache = new Map()
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u.split('?')[0]); return r.json() }
const arr = (d) => (Array.isArray(d) ? d : [d])
const times = (h) => h.time.map((x) => Date.parse(x + 'Z'))

// Hazy air expected at a place within 36 h, or null. Wind from the forecast decides which way is "upwind" (150 and 300 km). Never throws.
export function fetchHaze(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2), hit = cache.get(key)
  if (hit && Date.now() - hit.t < 600000) return hit.p
  const p = (async () => {
    try {
      const f = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=visibility,wind_speed_10m,wind_direction_10m&timezone=GMT&forecast_days=2`)
      const ft = times(f.hourly), ni = Math.max(0, ft.findIndex((x) => x >= Date.now() - 1800e3))
      const fromDeg = f.hourly.wind_speed_10m[ni] >= 5 ? f.hourly.wind_direction_10m[ni] : null // calm air: no meaningful upwind
      const pts = [{ lat, lon }, ...(fromDeg == null ? [] : upwindPoints(lat, lon, fromDeg))]
      const a = arr(await get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${pts.map((x) => x.lat).join(',')}&longitude=${pts.map((x) => x.lon).join(',')}&hourly=pm2_5&timezone=GMT&forecast_days=2`))
      const t0 = times(a[0].hourly)
      return analyseHaze({ time: t0, pm: a[0].hourly.pm2_5, vis: ft.map((_, i) => f.hourly.visibility[i]) /* same hourly grid */ }, a.slice(1).map((x, i) => ({ km: pts[i + 1].km, lat: pts[i + 1].lat, lon: pts[i + 1].lon, time: times(x.hourly), pm: x.hourly.pm2_5 })), fromDeg)
    } catch { return null }
  })()
  cache.set(key, { t: Date.now(), p })
  return p
}
