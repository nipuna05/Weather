// First-visit location guess from the network (approximate, city level at best; wrong behind a VPN or on some mobile networks).
// The proxy Worker answers with the location Cloudflare derives from the request. Returns a place object like the ones in data/cities.js, or null.
import { METEOALARM_URL } from './warnings'
import { nearestCity } from './places'

export async function guessFromNetwork() {
  if (!METEOALARM_URL) return null
  const r = await fetch(`${METEOALARM_URL}/whereami`, { cache: 'no-store' })
  if (!r.ok) return null
  const d = await r.json()
  if (d.status !== 'ok') return null
  const n = nearestCity(d.lat, d.lon)
  if (n && n.d < 40) return n.c // a city we already know (it brings its region and country path)
  let country = d.country || ''
  try { country = new Intl.DisplayNames(['en'], { type: 'region' }).of(d.country) || country } catch { /* keep the code */ }
  return { id: `ip|${d.lat.toFixed(2)},${d.lon.toFixed(2)}`, city: d.city || country || '📍', state: d.region || '', country, lat: d.lat, lon: d.lon }
}
