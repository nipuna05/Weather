import { MODELS, METNO } from './api'
import { fmtDTemp, fmtRain, fmtTemp, fmtWind } from './units'
import { t } from '../i18n'

const hourKeyFromUtcMs = (ms) => new Date(ms).toISOString().slice(0, 13)
export const median = (a) => {
  const v = a.filter((x) => x != null).sort((x, y) => x - y)
  if (!v.length) return null
  const m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

// Build one series per source, aligned to the main hourly time axis (location-local time strings).
export function buildSources(main, models, metno) {
  const offset = main.utc_offset_seconds
  const times = main.hourly.time
  const idx = new Map(times.map((t, i) => [t, i]))
  const blank = () => ({ temp: Array(times.length).fill(null), wind: Array(times.length).fill(null), precip: Array(times.length).fill(null) })
  const out = []

  // Open-Meteo "best match" (blend used for the main display)
  out.push({ id: 'best', label: 'Open-Meteo best match', note: 'Blend Open-Meteo picks for this location', // label is translated by srcLabel()
    temp: main.hourly.temperature_2m, wind: main.hourly.wind_speed_10m, precip: main.hourly.precipitation })

  if (models) {
    for (const m of MODELS) {
      const s = blank()
      models.hourly.time.forEach((t, j) => {
        const i = idx.get(t); if (i == null) return
        s.temp[i] = models.hourly[`temperature_2m_${m.id}`]?.[j] ?? null
        s.wind[i] = models.hourly[`wind_speed_10m_${m.id}`]?.[j] ?? null
        s.precip[i] = models.hourly[`precipitation_${m.id}`]?.[j] ?? null
      })
      if (s.temp.some((v) => v != null)) out.push({ ...m, ...s })
    }
  }
  if (metno) {
    const s = blank()
    const byKey = new Map(metno.map((p) => [p.time.slice(0, 13), p.data]))
    times.forEach((t, i) => {
      const d = byKey.get(hourKeyFromUtcMs(Date.parse(t + 'Z') - offset * 1000))
      if (!d) return
      s.temp[i] = d.instant.details.air_temperature ?? null
      s.wind[i] = d.instant.details.wind_speed != null ? d.instant.details.wind_speed * 3.6 : null // m/s -> km/h
      s.precip[i] = d.next_1_hours?.details?.precipitation_amount ?? null
    })
    if (s.temp.some((v) => v != null)) out.push({ ...METNO, ...s })
  }
  return out
}

export const nowIndex = (main) => {
  const local = new Date(Date.now() + main.utc_offset_seconds * 1000).toISOString().slice(0, 13) + ':00'
  const i = main.hourly.time.findIndex((t) => t >= local)
  return i < 0 ? 0 : i
}

const full = (arr) => arr.filter((v) => v != null)
// Per-source daily values computed identically from each source's hourly data (fair comparison).
export function dailyOf(src, main, dayOffset) {
  const date = main.daily.time[1 + dayOffset] // index 0 is yesterday (past_days=1)
  const ix = main.hourly.time.map((t, i) => (t.startsWith(date) ? i : -1)).filter((i) => i >= 0)
  const t = full(ix.map((i) => src.temp[i])), w = full(ix.map((i) => src.wind[i])), p = full(ix.map((i) => src.precip[i]))
  if (t.length < 20) return null // incomplete day for this source
  return { date, tmax: Math.max(...t), tmin: Math.min(...t), wmax: w.length ? Math.max(...w) : null, precip: p.length >= 20 ? p.reduce((a, b) => a + b, 0) : null }
}

export const srcLabel = (s) => (s.id === 'best' ? t('src.best') : s.label)
export const THRESHOLDS = { temp: 3, wind: 15, precip: 5 } // spread beyond this = sources disagree
// wind is km/h and temperature °C inside; shown in the chosen units. delta = a difference (spread), which converts without the +32
const fmt = (v, u, d = 0, delta = false) => (v == null ? '–' : u === ' km/h' ? fmtWind(v, d) : u === ' mm' ? fmtRain(v, d) : u === '°C' ? (delta ? fmtDTemp(v, d) : fmtTemp(v, d)) : `${v.toFixed(d)}${u}`)

export function buildComparison(main, sources) {
  const n = nowIndex(main)
  const rows = []
  const add = (key, unit, kind, get, digits = 0) => {
    const label = t('row.' + key)
    const cells = sources.map((s) => ({ src: s, v: get(s) }))
    const vals = cells.map((c) => c.v).filter((v) => v != null)
    const spread = vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : null
    rows.push({ label, unit, kind, cells, digits, median: median(vals), spread, disagree: spread != null && spread >= THRESHOLDS[kind] })
  }
  const slice = (arr, a, b) => full(arr.slice(a, b))
  add('now', '°C', 'temp', (s) => s.temp[n] ?? null, 1)
  add('todayHigh', '°C', 'temp', (s) => dailyOf(s, main, 0)?.tmax ?? null, 1)
  add('todayLow', '°C', 'temp', (s) => dailyOf(s, main, 0)?.tmin ?? null, 1)
  add('tomHigh', '°C', 'temp', (s) => dailyOf(s, main, 1)?.tmax ?? null, 1)
  add('tomLow', '°C', 'temp', (s) => dailyOf(s, main, 1)?.tmin ?? null, 1)
  add('rain24', ' mm', 'precip', (s) => { const v = slice(s.precip, n, n + 24); return v.length >= 20 ? v.reduce((a, b) => a + b, 0) : null }, 1)
  add('wind24', ' km/h', 'wind', (s) => { const v = slice(s.wind, n, n + 24); return v.length >= 20 ? Math.max(...v) : null })
  const claims = rows.filter((r) => r.disagree).map((r) => {
    const ordered = r.cells.filter((c) => c.v != null).sort((a, b) => b.v - a.v)
    const hi = ordered[0], lo = ordered[ordered.length - 1]
    return { row: r, text: t('cmp.claim', { row: r.label, hi: srcLabel(hi.src), hv: fmt(hi.v, r.unit, r.digits), lo: srcLabel(lo.src), lv: fmt(lo.v, r.unit, r.digits), sp: fmt(r.spread, r.unit, r.digits, true), med: fmt(r.median, r.unit, r.digits) }) }
  })
  return { rows, claims, fmt }
}

// Alerts derived from forecast data. Each says which sources support it.
const RULES = [
  { key: 'heat', tk: 'heat', icon: '🔥', metric: 'tmax', test: (v) => v >= 35, sev: (v) => (v >= 40 ? 'extreme' : 'warning'), unit: '°C' },
  { key: 'cold', tk: 'cold', icon: '🥶', metric: 'tmin', test: (v) => v <= -10, sev: (v) => (v <= -20 ? 'extreme' : 'warning'), unit: '°C' },
  { key: 'wind', tk: 'wind', icon: '💨', metric: 'wmax', test: (v) => v >= 60, sev: (v) => (v >= 90 ? 'extreme' : 'warning'), unit: ' km/h',  },
  { key: 'rain', tk: 'rain', icon: '🌧️', metric: 'precip', test: (v) => v >= 40, sev: (v) => (v >= 80 ? 'extreme' : 'warning'), unit: ' mm',  },
]
export function deriveAlerts(main, sources) {
  const out = []
  for (let d = 0; d < 4; d++) {
    for (const r of RULES) {
      const per = sources.map((s) => ({ s, v: dailyOf(s, main, d)?.[r.metric] ?? null })).filter((x) => x.v != null)
      const hit = per.filter((x) => r.test(x.v))
      if (!hit.length) continue
      const peak = Math.max(...per.map((x) => (r.key === 'cold' ? -x.v : x.v))) * (r.key === 'cold' ? -1 : 1)
      const worst = r.key === 'cold' ? Math.min(...hit.map((x) => x.v)) : Math.max(...hit.map((x) => x.v))
      out.push({
        id: `${r.key}-${d}`, icon: r.icon, title: t('al.' + r.tk), severity: r.sev(worst), day: main.daily.time[1 + d], tip: t('tip.' + r.tk),
        agree: hit.length, total: per.length,
        detail: per.map((x) => `${srcLabel(x.s)} ${fmt(x.v, r.unit)}`).join(' · '), peak,
      })
    }
    const uv = main.daily.uv_index_max[1 + d]
    if (uv >= 8) out.push({ id: `uv-${d}`, icon: '🕶️', title: t(uv >= 11 ? 'al.uvext' : 'al.uvhigh'), severity: uv >= 11 ? 'extreme' : 'watch', day: main.daily.time[1 + d], tip: t('tip.uv'), agree: 1, total: 1, detail: t('al.detailUv', { v: uv.toFixed(1) }) })
  }
  // Fog / mist: lowest hourly visibility in the next 48 h (only when humid, so smoke/dust is not mislabelled)
  const n0 = nowIndex(main), vis = main.hourly.visibility ?? []
  let low = null
  for (let i = n0; i < Math.min(n0 + 48, vis.length); i++) if (vis[i] != null && vis[i] < 2000 && (main.hourly.relative_humidity_2m[i] ?? 0) >= 85 && (!low || vis[i] < low.v)) low = { v: vis[i], i }
  if (low) out.push({ id: 'fog', icon: '🌫️', title: t('al.fog'), severity: low.v < 1000 ? 'warning' : 'watch', day: main.hourly.time[low.i].slice(0, 10), tip: t('tip.fog'), agree: 1, total: 1,
    detail: t('al.detailFog', { v: (low.v / 1000).toFixed(1), t: main.hourly.time[low.i].replace('T', ' ') }) })
  const code = main.daily.weather_code
  for (let d = 0; d < 4; d++) if (code[1 + d] >= 95) out.push({ id: `ts-${d}`, icon: '⛈️', title: t('al.ts'), severity: 'warning', day: main.daily.time[1 + d], tip: t('tip.ts'), agree: 1, total: 1, detail: t('al.detailTs', { c: code[1 + d] }) })
  return out
}

// ---- forecast confidence: how closely the independent models agree, day by day ----
const rank = { high: 0, medium: 1, low: 2 }
export function buildConfidence(main, sources) {
  const days = []
  for (let d = 0; d < 7; d++) {
    const per = sources.filter((s) => s.id !== 'best').map((s) => dailyOf(s, main, d)).filter(Boolean)
    const date = main.daily.time[1 + d]
    if (per.length < 3) { days.push({ date, level: null, n: per.length }); continue }
    const tm = per.map((p) => p.tmax), spT = Math.max(...tm) - Math.min(...tm)
    const rain = per.filter((p) => p.precip != null).map((p) => p.precip), wet = rain.filter((v) => v >= 1).length, dry = rain.length - wet
    const medR = median(rain), spR = rain.length ? Math.max(...rain) - Math.min(...rain) : 0
    const tLevel = spT <= 1.5 ? 'high' : spT <= 3 ? 'medium' : 'low'
    const rLevel = !rain.length ? 'high' : wet && dry ? (Math.min(wet, dry) >= 2 ? 'low' : 'medium') : wet && spR > Math.max(10, 0.8 * medR) ? 'medium' : 'high'
    const level = rank[tLevel] >= rank[rLevel] ? tLevel : rLevel
    const reason = level === 'high' ? null : rank[tLevel] >= rank[rLevel] ? { k: 'temp', sp: spT } : { k: wet && dry ? 'rain' : 'rainAmt' }
    days.push({ date, level, reason, n: per.length })
  }
  return days
}
