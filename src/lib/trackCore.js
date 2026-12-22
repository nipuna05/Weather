// Forecast track record: what the model said ONE DAY BEFORE vs what happened, over the last ~30 days (Open-Meteo previous-runs API).
// "What happened" is the model's own later analysis, the best freely available stand-in for a station reading. Pure (no imports).
// hourly: { time:['YYYY-MM-DDTHH:mm'], temperature_2m, temperature_2m_previous_day1, precipitation, precipitation_previous_day1 }
export function trackRecord(hourly, todayLocal) {
  const by = {}
  hourly.time.forEach((s, i) => {
    const d = s.slice(0, 10)
    if (d >= todayLocal) return // today is not finished
    const x = (by[d] ??= { n: 0, ta: [], tf: [], ra: 0, rf: 0 })
    const a = hourly.temperature_2m[i], f = hourly.temperature_2m_previous_day1[i], pa = hourly.precipitation[i], pf = hourly.precipitation_previous_day1[i]
    if (a == null || f == null || pa == null || pf == null) return
    x.n++; x.ta.push(a); x.tf.push(f); x.ra += pa; x.rf += pf
  })
  const days = Object.entries(by).filter(([, x]) => x.n >= 22).map(([d, x]) => ({ d, actual: Math.max(...x.ta), fc: Math.max(...x.tf), ra: x.ra, rf: x.rf })) // whole days only
  if (days.length < 7) return null
  const err = days.map((x) => x.fc - x.actual), abs = err.map(Math.abs), RAIN = 1 // mm: a "rain day"
  const hit = days.filter((x) => x.ra >= RAIN === x.rf >= RAIN).length, wet = days.filter((x) => x.ra >= RAIN), dry = days.filter((x) => x.ra < RAIN)
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
  return { n: days.length, maeTemp: Math.round(mean(abs) * 10) / 10, within2: Math.round((abs.filter((e) => e <= 2).length / days.length) * 100), bias: Math.round(mean(err) * 10) / 10,
    rainDays: wet.length, rainCaught: wet.filter((x) => x.rf >= RAIN).length, falseAlarms: dry.filter((x) => x.rf >= RAIN).length, rainRight: Math.round((hit / days.length) * 100), from: days[0].d, to: days[days.length - 1].d }
}
