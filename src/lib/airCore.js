// Air quality (US AQI scale) and pollen, from Open-Meteo's CAMS air-quality data. Pure (no imports).
export const AQI_LEVELS = [
  { id: 'good', max: 50, color: '#22c55e' }, { id: 'moderate', max: 100, color: '#eab308' }, { id: 'sensitive', max: 150, color: '#f97316' },
  { id: 'unhealthy', max: 200, color: '#ef4444' }, { id: 'very', max: 300, color: '#a855f7' }, { id: 'hazardous', max: Infinity, color: '#7e0023' },
]
export const aqiLevel = (aqi) => (aqi == null || Number.isNaN(aqi) ? null : AQI_LEVELS.find((l) => aqi <= l.max))

// Pollen is only modelled for Europe (CAMS Europe); elsewhere the API returns zeros, which would read as "no pollen". So: Europe only.
export const pollenCovered = (lat, lon) => lat >= 30 && lat <= 72 && lon >= -25 && lon <= 45
// grains/m3, a general scale (sensitivity differs from person to person and species to species)
export const pollenLevel = (g) => (g == null || g < 1 ? 'none' : g < 10 ? 'low' : g < 50 ? 'moderate' : g < 200 ? 'high' : 'veryhigh')
const POLLEN = ['alder', 'birch', 'grass', 'mugwort', 'olive', 'ragweed']

// json: Open-Meteo air-quality response (timezone=auto), hourly arrays + current. now = epoch ms.
export function airSummary(json, lat, lon, now = Date.now()) {
  const h = json?.hourly
  if (!h?.time?.length) return null
  const off = (json.utc_offset_seconds ?? 0) * 1000, t = h.time.map((s) => Date.parse(s + 'Z') - off)
  const i0 = Math.max(0, t.findIndex((x) => x + 3600e3 > now)), idx = t.map((_, i) => i).filter((i) => i >= i0 && t[i] <= now + 24 * 3600e3)
  const at = (k, i) => h[k]?.[i] ?? null
  const cur = json.current?.us_aqi ?? at('us_aqi', i0)
  if (cur == null) return null
  let pk = idx[0]; for (const i of idx) if ((at('us_aqi', i) ?? -1) > (at('us_aqi', pk) ?? -1)) pk = i
  const pollen = pollenCovered(lat, lon) ? POLLEN.map((id) => { const v = Math.max(0, ...idx.map((i) => at(id + '_pollen', i) ?? 0)); return { id, grains: Math.round(v), level: pollenLevel(v) } }).filter((p) => p.level !== 'none').sort((a, b) => b.grains - a.grains) : null
  return { aqi: Math.round(cur), level: aqiLevel(cur), pm25: at('pm2_5', i0), pm10: at('pm10', i0), o3: at('ozone', i0), no2: at('nitrogen_dioxide', i0), so2: at('sulphur_dioxide', i0),
    peak: at('us_aqi', pk) != null ? { aqi: Math.round(at('us_aqi', pk)), level: aqiLevel(at('us_aqi', pk)), atLocal: h.time[pk].slice(11, 16), tomorrow: h.time[pk].slice(0, 10) !== h.time[i0].slice(0, 10) } : null, pollen }
}
