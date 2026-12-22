import { CITIES } from '../data/cities'
import { deriveAround, pickNearby } from './nearbyCore'

const API = 'https://api.open-meteo.com/v1/forecast'
const HOURLY = 'visibility,relative_humidity_2m,weather_code,precipitation,wind_gusts_10m'
const cache = new Map() // key -> { t, p }: the forecast changes slowly, so ask at most every 10 minutes per place

// Hazards the forecast shows for cities around (lat, lon), in the same country first. Resolves to [] when nothing is expected.
export async function fetchAround(lat, lon, country) {
  const places = pickNearby({ lat, lon }, CITIES, country)
  if (!places.length) return []
  const key = lat.toFixed(2) + ',' + lon.toFixed(2)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.t < 600000) return hit.p
  const url = `${API}?latitude=${places.map((p) => p.lat).join(',')}&longitude=${places.map((p) => p.lon).join(',')}&hourly=${HOURLY}&forecast_days=2&timezone=auto`
  const p = fetch(url).then((r) => { if (!r.ok) throw new Error('open-meteo ' + r.status); return r.json() }).then((d) => deriveAround(places, Array.isArray(d) ? d : [d]))
  cache.set(key, { t: Date.now(), p })
  p.catch(() => cache.delete(key))
  return p
}
