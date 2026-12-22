import { METEOALARM_URL } from './warnings'


// ---------- 1. Worldwide: rainfall outlook for landslides (a model of rain and terrain, NOT an official warning) ----------
// Rule of thumb from Caine (1980), a global lower threshold for rain-triggered shallow landslides and debris flows:
//   total rain (mm) over D hours = 14.82 * D^0.61.  Exceeding it does not mean a slide happens; it means slides become possible on steep slopes.
export const caine = (D) => 14.82 * Math.pow(D, 0.61)
export const DURATIONS = [6, 12, 24, 48, 72]
const OM = 'https://api.open-meteo.com/v1'

export const levelOfRatio = (r) => (r >= 1.6 ? 'high' : r >= 1 ? 'elevated' : r >= 0.6 ? 'watch' : 'low')
export const terrainClass = (reliefM) => (reliefM == null ? 'unknown' : reliefM < 120 ? 'flat' : reliefM < 350 ? 'hilly' : 'steep')

// hourly: [{ t: ms (end of hour), mm }] spanning the past and the next days
export function analyseRain(hourly, now = Date.now(), terrain = 'unknown') {
  const sum = (endIdx, D) => { let s = 0; for (let i = Math.max(0, endIdx - D + 1); i <= endIdx; i++) s += hourly[i].mm || 0; return s }
  const nowIdx = hourly.findIndex((h) => h.t >= now)
  if (nowIdx < 0) return null
  let peak = { ratio: 0 }, sofar = { ratio: 0 }
  for (let i = nowIdx; i < Math.min(hourly.length, nowIdx + 48); i++) for (const D of DURATIONS) {
    const mm = sum(i, D), ratio = mm / caine(D)
    if (ratio > peak.ratio) peak = { ratio, D, mm, t: hourly[i].t }
    if (i === nowIdx && ratio > sofar.ratio) sofar = { ratio, D, mm }
  }
  let level = levelOfRatio(peak.ratio)
  // Without steep terrain a slide is unlikely whatever the rain; with unknown terrain do not claim more than "watch".
  if (terrain === 'flat') level = 'low'
  else if (terrain === 'unknown' && (level === 'elevated' || level === 'high')) level = 'watch'
  return { level, ratio: peak.ratio, D: peak.D, mm: peak.mm, peakT: peak.t, nowRatio: sofar.ratio, past72: sum(nowIdx, 72), next24: hourly.slice(nowIdx + 1, nowIdx + 25).reduce((s, h) => s + (h.mm || 0), 0), terrain }
}

export async function fetchRainSeries(lat, lon) {
  const q = new URLSearchParams({ latitude: lat, longitude: lon, hourly: 'precipitation', past_days: 7, forecast_days: 3, timezone: 'GMT' })
  const r = await fetch(`${OM}/forecast?${q}`)
  if (!r.ok) throw new Error('rain ' + r.status)
  const d = await r.json()
  return d.hourly.time.map((t, i) => ({ t: Date.parse(t + 'Z') + 3600e3, mm: d.hourly.precipitation[i] })) // value is the hour BEFORE its timestamp
}

const reliefCache = new Map()
export async function fetchRelief(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2)
  if (reliefCache.has(key)) return reliefCache.get(key)
  const pts = []; for (const a of [-0.04, 0, 0.04]) for (const b of [-0.04, 0, 0.04]) pts.push([lat + a, lon + b])
  const p = fetch(`${OM}/elevation?latitude=${pts.map((x) => x[0].toFixed(3))}&longitude=${pts.map((x) => x[1].toFixed(3))}`).then((r) => r.json()).then((d) => (d.elevation?.length ? Math.max(...d.elevation) - Math.min(...d.elevation) : null)).catch(() => null)
  reliefCache.set(key, p)
  return p
}

export async function fetchLandslideModel(lat, lon) {
  const [series, relief] = await Promise.all([fetchRainSeries(lat, lon), fetchRelief(lat, lon)])
  const a = analyseRain(series, Date.now(), terrainClass(relief))
  return a && { ...a, relief }
}

// ---------- 2. Sri Lanka: official NBRO district warnings (parsed from the DMC PDF by .github/workflows/landslide.yml) ----------
export const NBRO_URL = 'https://raw.githubusercontent.com/nipuna05/Weather/data/landslide-lk.json'
let cache
export async function fetchNbro() {
  if (cache && Date.now() - cache.t < 600000) return cache.p
  const p = fetch(NBRO_URL).then((r) => { if (!r.ok) throw new Error('nbro ' + r.status); return r.json() })
  cache = { t: Date.now(), p }
  p.catch(() => { cache = null })
  return p
}
export const nbroActive = (rep, now = Date.now()) => !!rep && Date.parse(rep.validTo) > now && Date.parse(rep.validFrom) <= now + 3600e3
const ORDER = ['yellow', 'amber', 'red']
// Highest level for a district and the divisional secretariats at each level
export function nbroDistrict(rep, name) {
  const d = rep?.districts?.find((x) => x.district.toLowerCase() === String(name).toLowerCase())
  if (!d) return null
  const level = [...ORDER].reverse().find((l) => d.levels[l].length)
  return level ? { level, levels: d.levels } : null
}
export const NBRO_SEVERITY = { yellow: 'watch', amber: 'warning', red: 'extreme' }

// ---------- 3. Official national landslide warnings through the proxy (Norway NVE, Hong Kong HKO, Japan JMA, Taiwan NCDR/SWCB, India NDMA Sachet, Nepal BIPAD; see worker/) ----------
export const OFFICIAL_SEVERITY = { yellow: 'watch', orange: 'warning', red: 'extreme' }
export async function fetchOfficialLandslides(lat, lon) {
  if (!METEOALARM_URL) return null
  const r = await fetch(`${METEOALARM_URL}/landslide?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`)
  if (!r.ok) throw new Error('landslide proxy ' + r.status)
  const d = await r.json()
  if (d.status === 'error') throw new Error('landslide feeds unavailable')
  return d.status === 'ok' ? { covered: d.covered, failed: d.failed || [], caveats: d.caveats || [], alerts: d.alerts } : { covered: [], failed: [], alerts: [] }
}
