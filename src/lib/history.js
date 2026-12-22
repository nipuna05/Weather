// Compare recent weather with the past: yesterday, previous week, last year and a 5-year baseline.
const DAILY = 'temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum'
const iso = (d) => d.toISOString().slice(0, 10)
const shiftYears = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + n); return iso(d) }
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null }
const sum = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((x, y) => x + y, 0) : null }

async function getJson(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`)
  return r.json()
}
const table = (d) => { const m = new Map(); d.daily.time.forEach((t, i) => m.set(t, { mean: d.daily.temperature_2m_mean[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i], rain: d.daily.precipitation_sum[i] })); return m }

// today = location-local date (YYYY-MM-DD). Recent days come from the forecast service's past data,
// the long baseline from the ERA5 reanalysis archive, so small systematic differences between the two are possible.
export async function fetchHistory(lat, lon, today) {
  const start = shiftYears(today, -5)
  const [recent, arch] = await Promise.all([
    getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&past_days=45&forecast_days=1&daily=${DAILY}`),
    getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&timezone=auto&start_date=${start}&end_date=${addDays(today, -6)}&daily=${DAILY}`),
  ])
  const R = table(recent), A = table(arch)
  const get = (map, d) => map.get(d) ?? null
  const win = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)))
  const stat = (days, src) => {
    const rows = days.map((d) => get(src, d)).filter(Boolean)
    return { n: rows.length, mean: avg(rows.map((r) => r.mean)), max: avg(rows.map((r) => r.max)), min: avg(rows.map((r) => r.min)), rain: sum(rows.map((r) => r.rain)), rainyDays: rows.filter((r) => r.rain >= 1).length,
      hottest: rows.length ? Math.max(...rows.map((r) => r.max)) : null, coldest: rows.length ? Math.min(...rows.map((r) => r.min)) : null }
  }
  const yesterday = addDays(today, -1)
  const out = { today, windows: {}, series30: [] }

  // 7 days vs the 7 before, and 30 days vs same dates last year / 5-year baseline
  const w7 = win(yesterday, 7), w7prev = win(addDays(yesterday, -7), 7), w30 = win(yesterday, 30)
  out.windows.week = { label: [w7[0], w7[6]], now: stat(w7, R), prev: stat(w7prev, R), lastYear: stat(w7.map((d) => shiftYears(d, -1)), A) }
  out.windows.month = {
    label: [w30[0], w30[29]], now: stat(w30, R), lastYear: stat(w30.map((d) => shiftYears(d, -1)), A),
    base5: (() => { const ys = [1, 2, 3, 4, 5].map((y) => stat(w30.map((d) => shiftYears(d, -y)), A)); return { n: ys.filter((y) => y.n).length, mean: avg(ys.map((y) => y.mean)), max: avg(ys.map((y) => y.max)), min: avg(ys.map((y) => y.min)), rain: avg(ys.map((y) => y.rain)), rainyDays: avg(ys.map((y) => y.rainyDays)) } })(),
  }
  out.series30 = w30.map((d) => {
    const ly = get(A, shiftYears(d, -1)), cur = get(R, d)
    const b = [1, 2, 3, 4, 5].map((y) => get(A, shiftYears(d, -y))).filter(Boolean)
    return { d, now: cur?.mean ?? null, lastYear: ly?.mean ?? null, base5: avg(b.map((x) => x.mean)), rain: cur?.rain ?? null, rainLY: ly?.rain ?? null }
  })
  return out
}
