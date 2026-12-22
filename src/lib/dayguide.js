// "Best time to go out", what to wear and UV burn time, worked out from the hourly forecast. Pure (no imports), tested in plain Node.
// Times are PLACE-LOCAL strings ("2026-12-22T15:00"), exactly as Open-Meteo returns them with timezone=auto.
const pad = (n) => String(n).padStart(2, '0')
const wall = (s) => s.slice(11, 16)

export function hoursOf(main) {
  const h = main.hourly, off = (main.utc_offset_seconds ?? 0) * 1000
  return h.time.map((s, i) => ({ local: s, date: s.slice(0, 10), t: Date.parse(s + 'Z') - off, temp: h.temperature_2m[i], feels: h.apparent_temperature?.[i] ?? h.temperature_2m[i], prob: h.precipitation_probability?.[i] ?? 0, mm: h.precipitation?.[i] ?? 0, wind: h.wind_speed_10m?.[i] ?? 0, uv: h.uv_index?.[i] ?? 0, vis: h.visibility?.[i] ?? 20000, code: h.weather_code?.[i] ?? 0 }))
}

// 0-100: how pleasant an hour is outdoors (no rain, mild, calm, low UV, clear air).
export function hourScore(h) {
  let s = 100
  s -= h.mm >= 0.5 ? 60 : h.mm >= 0.1 ? 40 : h.prob >= 60 ? 35 : h.prob >= 40 ? 25 : h.prob >= 20 ? 10 : 0
  s -= h.feels < 20 ? Math.min(50, 3 * (20 - h.feels)) : h.feels > 29 ? Math.min(50, 4 * (h.feels - 29)) : 0
  s -= h.wind >= 40 ? 30 : h.wind >= 30 ? 15 : h.wind >= 20 ? 5 : 0
  s -= h.uv >= 11 ? 25 : h.uv >= 8 ? 15 : h.uv >= 6 ? 8 : 0
  s -= h.vis < 1000 ? 30 : h.vis < 5000 ? 10 : 0
  s -= h.code >= 95 ? 50 : 0
  return Math.max(0, Math.round(s))
}

export const uvLevel = (uv) => (uv < 3 ? 'low' : uv < 6 ? 'moderate' : uv < 8 ? 'high' : uv < 11 ? 'veryhigh' : 'extreme')
// Minutes of midday sun before fair skin (skin type II) starts to burn: the usual rule of thumb 200 / UV index. Darker skin takes longer; sunscreen extends it.
export const burnMinutes = (uv) => (uv < 1 ? null : Math.min(120, Math.max(5, Math.round(200 / uv / 5) * 5)))

const daylight = (h, daily) => { const i = daily.time.indexOf(h.date); return i >= 0 && h.local >= daily.sunrise[i] && h.local <= daily.sunset[i] }

function bestOn(hours, daily, date, now) {
  const day = hours.filter((h) => h.date === date && daylight(h, daily) && h.t + 3600e3 > now)
  let best = null
  for (let i = 0; i < day.length; i++) {
    let sum = 0
    for (let j = i; j < Math.min(day.length, i + 6); j++) {
      if (hourScore(day[j]) < 75 || (j > i && day[j].t - day[j - 1].t !== 3600e3)) break
      sum += hourScore(day[j])
      if (j > i && (!best || sum > best.sum)) best = { sum, from: day[i], to: day[j] }
    }
  }
  return best && { start: best.from.t, end: best.to.t + 3600e3, startLocal: wall(best.from.local), endLocal: pad((+wall(best.to.local).slice(0, 2) + 1) % 24) + ':00', date, score: Math.round(best.sum / (Math.round((best.to.t - best.from.t) / 3600e3) + 1)) }
}

export function dayGuide(main, now = Date.now()) {
  const hours = hoursOf(main), daily = main.daily
  const here = hours.find((h) => h.t <= now && now < h.t + 3600e3) ?? hours.find((h) => h.t > now)
  if (!here) return null
  const today = here.date, tomorrow = daily.time[daily.time.indexOf(today) + 1] ?? null
  let best = bestOn(hours, daily, today, now), day = 'today'
  if (!best && tomorrow) { best = bestOn(hours, daily, tomorrow, now); day = 'tomorrow' }
  // wettest 3 h of the rest of today
  const rest = hours.filter((h) => h.date === today && h.t + 3600e3 > now)
  let wet = null
  for (let i = 0; i + 2 < rest.length; i++) { const mm = rest[i].mm + rest[i + 1].mm + rest[i + 2].mm; if (mm >= 1 && (!wet || mm > wet.mm)) wet = { mm: Math.round(mm * 10) / 10, from: wall(rest[i].local), to: pad((+wall(rest[i + 2].local).slice(0, 2) + 1) % 24) + ':00' } }
  const di = daily.time.indexOf(today), up = hours.filter((h) => h.date === today && daylight(h, daily)), pk = up.reduce((a, h) => (!a || h.uv > a.uv ? h : a), null)
  const uv = pk && pk.uv >= 0.5 ? { peak: Math.round(pk.uv * 10) / 10, at: wall(pk.local), level: uvLevel(pk.uv), burnMin: burnMinutes(pk.uv) } : null
  // what to wear for the next 12 h
  const nx = hours.filter((h) => h.t + 3600e3 > now && h.t < now + 12 * 3600e3), feels = nx.map((h) => h.feels), wear = []
  const maxProb = Math.max(0, ...nx.map((h) => h.prob)), sumMm = nx.reduce((s, h) => s + h.mm, 0), gust = Math.max(0, ...nx.map((h) => h.wind))
  if (sumMm >= 5) wear.push('raincoat'); else if (maxProb >= 40 || sumMm >= 1) wear.push('umbrella')
  if (feels.length && Math.min(...feels) < 10) wear.push('coat'); else if (feels.length && Math.min(...feels) < 18) wear.push('layer')
  if (feels.length && Math.max(...feels) >= 30) wear.push('light')
  if (feels.length && Math.max(...feels) >= 33) wear.push('water')
  if (uv && uv.peak >= 6) wear.push('hat'); if (uv && uv.peak >= 3) wear.push('sunscreen')
  if (gust >= 35) wear.push('windbreaker')
  return { today, best, bestDay: best ? day : null, wet, sun: di >= 0 ? { rise: wall(daily.sunrise[di]), set: wall(daily.sunset[di]) } : null, uv, wear, rain: { maxProb, mm: Math.round(sumMm * 10) / 10 } }
}
