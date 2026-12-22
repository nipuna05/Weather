// Rain in the next hours from Open-Meteo's 15-minute precipitation. Each value is the total of the 15 minutes BEFORE its timestamp.
const OM = 'https://api.open-meteo.com/v1/forecast'
export const WET = 0.1 // mm per 15 min (about 0.4 mm/h): below this is treated as dry
export const HOURS = 6

// Areas where Open-Meteo has genuinely 15-minute models (approximate boxes); elsewhere the values are interpolated from hourly data.
const HIRES = [[43, -6, 56, 25], [24, -130, 55, -60], [30, 128, 46, 146]]
export const isHires = (lat, lon) => HIRES.some(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e)

export async function fetchNowcast(lat, lon) {
  const q = new URLSearchParams({ latitude: lat, longitude: lon, timezone: 'auto', minutely_15: 'precipitation', forecast_minutely_15: HOURS * 4, past_minutely_15: 4 })
  const r = await fetch(`${OM}?${q}`)
  if (!r.ok) throw new Error('nowcast ' + r.status)
  const d = await r.json()
  const m = d.minutely_15
  if (!m?.time?.length) throw new Error('no 15-minute data')
  const off = d.utc_offset_seconds * 1000
  return { lat, lon, slots: m.time.map((t, i) => ({ end: Date.parse(t + 'Z') - off, mm: m.precipitation[i] ?? 0 })) }
}

export const levelOf = (mm15) => (mm15 < 0.63 ? 'light' : mm15 < 1.9 ? 'moderate' : 'heavy') // about <2.5, <7.6, >=7.6 mm/h

// state: 'raining' (minutes until it stops, null if past the window) | 'soon' (minutes until it starts) | 'dry'
export function analyseNowcast(nc, now = Date.now()) {
  const slots = nc.slots.map((s) => ({ ...s, start: s.end - 900000 }))
  const cur = slots.find((s) => s.start <= now && now < s.end)
  const future = slots.filter((s) => s.end > now)
  const round5 = (ms) => Math.max(0, Math.round(ms / 300000) * 5)
  let out
  if (cur && cur.mm >= WET) {
    const dry = future.find((s) => s.mm < WET)
    out = { state: 'raining', level: levelOf(Math.max(...future.slice(0, 4).map((s) => s.mm))), min: dry ? round5(dry.start - now) : null }
  } else {
    const wet = future.find((s) => s.mm >= WET)
    out = wet ? { state: 'soon', level: levelOf(Math.max(...future.filter((s) => s.start - wet.start < 3600000).map((s) => s.mm))), min: round5(wet.start - now) } : { state: 'dry' }
  }
  return { ...out, bars: future.slice(0, 12).map((s) => ({ t: s.end, mm: s.mm })), hires: isHires(nc.lat, nc.lon) }
}
