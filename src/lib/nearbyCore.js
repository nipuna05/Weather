// "Around you": hazards the forecast shows coming for cities near the viewed place (fog, heavy rain, strong gusts).
// Pure functions (no imports) so they can be tested offline. Everything here is ESTIMATED from weather models; it is not an agency warning.
const R = Math.PI / 180
export const kmBetween = (a, b, c, d) => { const x = Math.sin(((c - a) * R) / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)) }

export const HOURS = 36 // look this far ahead
export const FOG_MIN_HOURS = 2 // a single foggy hour in a model is noise; two in a row is a pattern
export const FOG_RH = 85 // fog needs humid air: drier low visibility is haze, smoke or dust
// Severity thresholds. Fog: WMO convention (fog < 1 km, dense < 500 m here, very dense < 200 m). Rain: mm in 24 h. Gusts: km/h (Beaufort 7 / 8 / 10).
export const T = { fog: [1000, 500, 200], rain: [50, 100, 200], gust: [50, 62, 89] }
const SEV = ['watch', 'warning', 'extreme']

// Nearest cities to `origin`, spread out (at least `gap` km apart), preferring the same country.
export function pickNearby(origin, cities, country, { n = 8, maxKm = 400, gap = 30 } = {}) {
  const cand = cities.map((c) => ({ c, d: kmBetween(origin.lat, origin.lon, c.lat, c.lon) }))
    .filter((x) => x.d > 15 && x.d <= maxKm) // closer than 15 km is the same weather as the place itself
    .sort((a, b) => a.d + (a.c.country === country ? 0 : 150) - (b.d + (b.c.country === country ? 0 : 150)))
  const out = []
  for (const x of cand) {
    if (out.length >= n) break
    if (out.some((o) => kmBetween(o.lat, o.lon, x.c.lat, x.c.lon) < gap)) continue
    out.push({ name: x.c.city, lat: x.c.lat, lon: x.c.lon, d: x.d })
  }
  return out
}

const stamp = (s, off) => Date.parse(s + 'Z') - off * 1000 // Open-Meteo local time string + utc offset -> epoch ms
const level = (v, th, below) => { let l = -1; th.forEach((x, i) => { if (below ? v < x : v >= x) l = i }); return l }

// series: one Open-Meteo result per place: { utc_offset_seconds, hourly: { time, visibility, relative_humidity_2m, weather_code, precipitation, wind_gusts_10m } }
export function deriveAround(places, series, now = Date.now()) {
  const found = { fog: [], rain: [], gust: [] }
  places.forEach((p, i) => {
    const s = series[i]
    if (!s?.hourly?.time) return
    const h = s.hourly, off = s.utc_offset_seconds || 0
    const t = h.time.map((x) => stamp(x, off))
    const idx = []
    for (let k = 0; k < t.length; k++) if (t[k] + 3600e3 > now && t[k] < now + HOURS * 3600e3) idx.push(k) // hours that are current or ahead
    // fog: runs of foggy hours
    const foggy = (k) => {
      const v = h.visibility?.[k], code = h.weather_code?.[k], rh = h.relative_humidity_2m?.[k]
      if (v == null || v >= T.fog[0]) return false
      if (code >= 51 && code !== 45 && code !== 48) return false // rain/snow/thunder cuts visibility too, but that is not fog
      return code === 45 || code === 48 || (rh != null && rh >= FOG_RH)
    }
    let run = []
    const flush = () => {
      if (run.length >= FOG_MIN_HOURS) {
        const min = Math.min(...run.map((k) => h.visibility[k]))
        found.fog.push({ p, sev: level(min, T.fog, true), val: Math.round(min / 10) * 10, from: t[run[0]], to: t[run[run.length - 1]] + 3600e3 })
      }
      run = []
    }
    for (const k of idx) { if (foggy(k)) run.push(k); else flush() }
    flush()
    // heavy rain: the wettest 24 h window
    let best = 0, bestAt = null
    for (let a = 0; a < idx.length; a++) {
      let sum = 0
      for (let b = a; b < Math.min(idx.length, a + 24); b++) sum += h.precipitation?.[idx[b]] || 0
      if (sum > best) { best = sum; bestAt = a }
    }
    if (bestAt != null && level(best, T.rain, false) >= 0) found.rain.push({ p, sev: level(best, T.rain, false), val: Math.round(best), from: t[idx[bestAt]], to: t[idx[Math.min(idx.length - 1, bestAt + 23)]] + 3600e3 })
    // gusts
    let g = 0, gk = null
    for (const k of idx) { const v = h.wind_gusts_10m?.[k]; if (v != null && v > g) { g = v; gk = k } }
    if (gk != null && level(g, T.gust, false) >= 0) found.gust.push({ p, sev: level(g, T.gust, false), val: Math.round(g), from: t[gk], to: t[gk] + 3600e3 })
  })
  const out = []
  for (const [hazard, list] of Object.entries(found)) {
    if (!list.length) continue
    const sev = Math.max(...list.map((x) => x.sev))
    out.push({
      id: hazard, hazard, severity: SEV[sev], d: Math.min(...list.map((x) => x.p.d)),
      from: Math.min(...list.map((x) => x.from)), to: Math.max(...list.map((x) => x.to)),
      val: hazard === 'fog' ? Math.min(...list.map((x) => x.val)) : Math.max(...list.map((x) => x.val)),
      places: list.sort((a, b) => a.p.d - b.p.d).map((x) => ({ name: x.p.name, d: Math.round(x.p.d), sev: SEV[x.sev], val: x.val })),
    })
  }
  return out
}
