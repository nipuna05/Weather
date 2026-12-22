// Sea state for coastal places (Open-Meteo marine model). Pure (no imports). Wave height = significant wave height in metres.
// Bands follow the WMO / Douglas sea state scale. The advice is general guidance for small boats, not a notice from a marine authority.
export const SEA_LEVELS = [
  { id: 'calm', max: 0.5, color: '#22c55e' }, { id: 'slight', max: 1.25, color: '#84cc16' }, { id: 'moderate', max: 2.5, color: '#eab308' },
  { id: 'rough', max: 4, color: '#f97316' }, { id: 'veryrough', max: 6, color: '#ef4444' }, { id: 'high', max: Infinity, color: '#7e0023' },
]
export const seaLevel = (m) => (m == null || Number.isNaN(m) ? null : SEA_LEVELS.find((l) => m < l.max))
// small open boats: 'ok' under 1.25 m, 'caution' 1.25-2.5 m, 'avoid' 2.5 m and above
export const boatAdvice = (m) => (m == null ? null : m < 1.25 ? 'ok' : m < 2.5 ? 'caution' : 'avoid')

export function seaSummary(json, now = Date.now()) {
  const h = json?.hourly
  if (!h?.time?.length || !h.wave_height?.some((v) => v != null)) return null // inland: the model has no sea there
  const off = (json.utc_offset_seconds ?? 0) * 1000, t = h.time.map((s) => Date.parse(s + 'Z') - off)
  const i0 = Math.max(0, t.findIndex((x) => x + 3600e3 > now)), w = (i) => h.wave_height[i]
  const win = (hrs) => t.map((_, i) => i).filter((i) => i >= i0 && t[i] <= now + hrs * 3600e3 && w(i) != null)
  const w24 = win(24), w72 = win(72)
  if (!w24.length) return null
  const mx = (ids) => ids.reduce((a, i) => (w(i) > w(a) ? i : a), ids[0])
  const p24 = mx(w24), p72 = mx(w72), r = (v) => Math.round(v * 10) / 10
  return { now: r(w(i0) ?? w(w24[0])), period: h.wave_period?.[i0] ?? null, swell: h.swell_wave_height?.[i0] ?? null, dir: h.wave_direction?.[i0] ?? null,
    max24: { m: r(w(p24)), atLocal: h.time[p24].slice(11, 16), day: h.time[p24].slice(0, 10) }, max72: { m: r(w(p72)), day: h.time[p72].slice(0, 10), atLocal: h.time[p72].slice(11, 16) },
    level: seaLevel(w(i0) ?? w(w24[0])), peakLevel: seaLevel(w(p72)), advice: boatAdvice(w(p24)), adviceLater: boatAdvice(w(p72)) }
}
