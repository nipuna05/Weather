import { CITIES } from '../data/cities'
import { consensus, pickNearby } from './nearbyCore'
import { METEOALARM_URL } from './warnings'

const API = 'https://api.open-meteo.com/v1/forecast'
const HOURLY = ['visibility', 'relative_humidity_2m', 'weather_code', 'precipitation', 'wind_gusts_10m']
export const MODELS = ['icon_global', 'gfs_global', 'ecmwf_ifs025'] // independent forecast models (DWD, NOAA, ECMWF); a hazard needs 2 of them to count as confirmed
const cache = new Map() // key -> { t, p }: forecasts change slowly, so ask at most every 10 minutes per place

// Split one multi-model Open-Meteo answer (keys like visibility_icon_global) into one series per model, in the shape nearbyCore expects.
export function splitModels(results) {
  const out = Object.fromEntries(MODELS.map((m) => [m, []]))
  for (const o of results) {
    for (const m of MODELS) {
      const hourly = { time: o?.hourly?.time }
      for (const v of HOURLY) hourly[v] = o?.hourly?.[`${v}_${m}`]
      out[m].push({ utc_offset_seconds: o?.utc_offset_seconds, hourly })
    }
  }
  return out
}

// Hazards the forecast shows for cities around (lat, lon), same country first. Each has `confirmed` (2+ models agree) and `agree`/`of`.
export async function fetchAround(lat, lon, country) {
  const places = pickNearby({ lat, lon }, CITIES, country)
  if (!places.length) return []
  const key = lat.toFixed(2) + ',' + lon.toFixed(2)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.t < 600000) return hit.p
  const url = `${API}?latitude=${places.map((p) => p.lat).join(',')}&longitude=${places.map((p) => p.lon).join(',')}&hourly=${HOURLY.join(',')}&models=${MODELS.join(',')}&forecast_days=2&timezone=auto`
  const p = fetch(url).then((r) => { if (!r.ok) throw new Error('open-meteo ' + r.status); return r.json() }).then((d) => consensus(places, splitModels(Array.isArray(d) ? d : [d])))
  cache.set(key, { t: Date.now(), p })
  p.catch(() => cache.delete(key))
  return p
}

// Airport observations (METAR) around a point, read through the proxy; [] when there is no proxy or no airport.
const obsCache = new Map()
export function fetchStations(lat, lon) {
  if (!METEOALARM_URL) return Promise.resolve([])
  const key = lat.toFixed(1) + ',' + lon.toFixed(1), hit = obsCache.get(key)
  if (hit && Date.now() - hit.t < 300000) return hit.p
  const p = fetch(`${METEOALARM_URL}/metar?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&r=150`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('metar ' + r.status)))).then((d) => (d.status === 'ok' ? d.stations : Promise.reject(new Error('metar ' + d.status))))
  obsCache.set(key, { t: Date.now(), p })
  p.catch(() => obsCache.delete(key))
  return p
}
