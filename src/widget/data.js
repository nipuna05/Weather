// Data for the compact widget: a small forecast request (current + a few days), plus the same warning sources the app uses for its urgent banner.
import { CITIES } from '../data/cities'
import { searchPlaces } from '../lib/api'
import { guessCityFromTimeZone } from '../lib/places'
import { fetchOfficialAround, fetchHazards } from '../lib/warnings'
import { fetchAround, fetchStations } from '../lib/nearby'
import { pickNearby } from '../lib/nearbyCore'
import { fetchQuakeFeatures } from '../lib/mapdata'
import { buildMessages, important } from '../lib/messages'

export async function fetchCompact(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 6,
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  })
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`)
  if (!r.ok) throw new Error('forecast ' + r.status)
  return r.json()
}

// Which place to show: a tracked city id, coordinates, a name to look up, or (nothing given) the visitor's time-zone city.
export async function resolvePlace(p) {
  if (p.c) { const c = CITIES.find((x) => x.id === p.c); if (c) return c }
  if (p.lat != null) return { id: `w|${p.lat.toFixed(3)},${p.lon.toFixed(3)}`, city: p.n || `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`, state: p.st || '', country: p.cn || '', lat: p.lat, lon: p.lon }
  if (p.p) {
    const local = CITIES.find((x) => x.city.toLowerCase() === p.p.toLowerCase())
    if (local) return local
    const hit = (await searchPlaces(p.p))[0]
    if (hit) return hit
  }
  return guessCityFromTimeZone() ?? CITIES.find((c) => c.city === 'Colombo')
}

// The most serious confirmed warnings near the place (official agencies, and forecast hazards that several models or an airport report confirm).
// Each source reports as soon as it answers, so an official warning is not held up by the slowest feed. Returns a function that stops the updates.
export function watchUrgent(loc, onUpdate) {
  let stopped = false
  const st = {}
  const center = { lat: loc.lat, lon: loc.lon }
  const push = () => { if (!stopped) onUpdate(important(buildMessages({ ...st, loc, center, radiusKm: 0, derived: [], rivers: [], landslide: undefined }))) }
  const go = (key, p, fallback) => p.then((v) => { st[key] = v }, () => { st[key] = fallback }).then(push)
  go('official', fetchOfficialAround(loc, pickNearby(loc, CITIES, loc.country, { n: 6, maxKm: 250 })), { alerts: [], status: [], feeds: [] })
  go('haz', fetchHazards(loc.lat, loc.lon, 400), { items: [], ok: {} })
  go('quakes', fetchQuakeFeatures(), [])
  go('around', fetchAround(loc.lat, loc.lon, loc.country), [])
  go('stations', fetchStations(loc.lat, loc.lon), [])
  return () => { stopped = true }
}
