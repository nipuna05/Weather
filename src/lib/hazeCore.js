// "Hazy air expected": forecast PM2.5 (CAMS atmosphere model) at a place, with the air UPWIND of it as context. Pure (no imports), testable in plain Node.
// It is an estimate from ONE model, and part of an evening rise is the normal daily cycle (the air layer near the ground gets shallow), so it is never called a warning.
const R = Math.PI / 180
export const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]

// Point `km` away from (lat, lon) towards the compass bearing `deg`. Wind direction is where the wind comes FROM, so upwind = that bearing.
export function pointAt(lat, lon, deg, km) {
  const d = km / 6371, b = deg * R, p1 = lat * R, l1 = lon * R
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b))
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2))
  return { lat: +(p2 / R).toFixed(3), lon: +((((l2 / R + 540) % 360) - 180)).toFixed(3) }
}
export const upwindPoints = (lat, lon, fromDeg, kms = [150, 300]) => kms.map((km) => ({ ...pointAt(lat, lon, fromDeg, km), km }))

const US_SENSITIVE = 35.5, US_UNHEALTHY = 55.5
// local: { time:[ms], pm:[ug/m3], vis?:[m] }   up: [{ km, lat, lon, time:[ms], pm:[...] }]  (origin = the hazier upwind point, when the upwind air is hazy too)   -> null when nothing worth saying
export function analyseHaze(local, up = [], fromDeg = null, now = Date.now()) {
  const idx = local.time.map((t, i) => i).filter((i) => local.time[i] >= now - 3600e3 && local.time[i] <= now + 36 * 3600e3 && local.pm[i] != null)
  if (idx.length < 6) return null
  const at = (arr, time, t) => { const i = time.findIndex((x) => x >= t - 1800e3); return i < 0 ? null : arr[i] }
  const cur = at(local.pm, local.time, now)
  if (cur == null) return null
  let pk = idx[0]; for (const i of idx) if (local.pm[i] > local.pm[pk]) pk = i
  const peak = local.pm[pk]
  if (peak < US_SENSITIVE) return null
  const rise = peak / Math.max(cur, 1)
  // only a real rise is news; an already-hazy day is shown by the air-quality card. 55+ needs a 1.3x rise, 35-55 needs 1.5x.
  if (peak - cur < 10 || rise < (peak >= US_UNHEALTHY ? 1.3 : 1.5)) return null
  const ups = up.map((u) => ({ km: u.km, lat: u.lat, lon: u.lon, pm: Math.round(at(u.pm, u.time, now) ?? 0) })), origin = ups.length ? ups.reduce((a, u) => (u.pm > a.pm ? u : a), ups[0]) : null // the hazier upwind point is where it comes from
  const upNow = up.length ? Math.round(up.reduce((s, u) => s + (at(u.pm, u.time, now) ?? 0), 0) / up.length) : null
  const vi = idx.filter((i) => local.vis && local.vis[i] != null), vmin = vi.length ? vi.reduce((a, i) => (local.vis[i] < local.vis[a] ? i : a), vi[0]) : null
  return { level: peak >= US_UNHEALTHY ? 'u' : 's', cur: Math.round(cur), peak: Math.round(peak), peakAt: local.time[pk], upNow, upHazy: upNow != null && upNow >= Math.max(30, cur * 0.8), origin: origin && origin.lat != null ? origin : null, from: fromDeg == null ? null : compass(fromDeg),
    visKm: vmin != null && local.vis[vmin] < 5000 ? Math.round(local.vis[vmin] / 100) / 10 : null, visAt: vmin != null ? local.time[vmin] : null }
}
