import { useEffect, useMemo, useState } from 'react'
import { fmtDate, fmtNum, t, useLang } from '../i18n'
import { fetchHistory } from '../lib/history'
import { fmtDTemp, fmtRain, fmtTemp, rainLabel, rainNum, sgnDTemp, sgnRain, tempLabel, toTemp } from '../lib/units'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ax, tip, C } from './Charts'

const f1 = (v, u = '') => (v == null ? '–' : `${v.toFixed(1)}${u}`)
const sgn = (v, d = 1) => (v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(d))
const dd = (s) => fmtDate(s + 'T12:00', { day: 'numeric', month: 'short' })

// colour a difference: warmer = orange, cooler = blue (temperature); wetter = blue, drier = amber (rain)
function Delta({ v, kind, unit = '', digits = 1 }) {
  if (v == null || Number.isNaN(v)) return <span className="muted">–</span>
  const small = kind === 'temp' ? Math.abs(v) < 0.3 : Math.abs(v) < 1
  const cls = small ? 'd0' : kind === 'temp' ? (v > 0 ? 'dw' : 'dc') : v > 0 ? 'dc' : 'dw'
  const shown = kind === 'temp' ? sgnDTemp(v, digits) : unit === ' mm' ? sgnRain(v, digits) : `${sgn(v, digits)}${unit}` // v is a °C / mm difference here
  return <span className={'delta ' + cls}>{v > 0 && !small ? '▲' : v < 0 && !small ? '▼' : '≈'} {shown}</span>
}

const show = (v, kind, u) => (kind === 'temp' ? fmtTemp(v, 1) : u === ' mm' ? fmtRain(v, 1) : f1(v, u))
function Table({ w, cols }) {
  const rows = [
    ['hist.avgTemp', (s) => s?.mean, '°C', 'temp'], ['hist.avgMax', (s) => s?.max, '°C', 'temp'], ['hist.avgMin', (s) => s?.min, '°C', 'temp'],
    ['hist.total', (s) => s?.rain, ' mm', 'rain'], ['hist.rainyDays', (s) => s?.rainyDays, '', 'rain'],
  ]
  return (
    <div className="scroll"><table className="cmp">
      <thead><tr><th></th><th>{t('hist.thisPeriod')}</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map(([k, get, u, kind]) => (
        <tr key={k}><td>{t(k, { one: fmtRain(1, 0) })}</td><td><b>{show(get(w.now), kind, u)}</b></td>
          {cols.map((c) => { const o = get(w[c.key]); const cur = get(w.now); return <td key={c.key}>{show(o, kind, u)} <Delta v={cur != null && o != null ? cur - o : null} kind={kind} unit={u} /></td> })}
        </tr>))}</tbody>
    </table></div>
  )
}

export default function History({ loc, main, tick }) {
  useLang()
  const [h, setH] = useState(null), [err, setErr] = useState(false)
  const today = useMemo(() => new Date(Date.now() + main.utc_offset_seconds * 1000).toISOString().slice(0, 10), [main.utc_offset_seconds, Math.floor(tick / 30)]) // eslint-disable-line
  useEffect(() => { let off = false; setH(null); setErr(false); fetchHistory(loc.lat, loc.lon, today).then((x) => !off && setH(x)).catch(() => !off && setErr(true)); return () => { off = true } }, [loc.lat, loc.lon, today])

  // today vs yesterday by hour (from the forecast response, which includes yesterday)
  const hourly = useMemo(() => {
    const T = main.hourly.time, v = main.hourly.temperature_2m
    const y = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)
    const nowH = new Date(Date.now() + main.utc_offset_seconds * 1000).getUTCHours()
    const rows = Array.from({ length: 24 }, (_, hh) => {
      const k = String(hh).padStart(2, '0')
      const iy = T.indexOf(`${y}T${k}:00`), it = T.indexOf(`${today}T${k}:00`)
      return { h: k + ':00', hh, yesterday: iy >= 0 ? v[iy] : null, today: it >= 0 ? v[it] : null }
    })
    const done = rows.filter((r) => r.hh <= nowH && r.today != null && r.yesterday != null)
    const diff = done.length ? done.reduce((a, r) => a + (r.today - r.yesterday), 0) / done.length : null
    return { rows, diff, nowH, ymax: Math.max(...rows.map((r) => r.yesterday ?? -99)), tmax: Math.max(...rows.map((r) => r.today ?? -99)) }
  }, [main, today])

  const week = h?.windows.week, month = h?.windows.month
  const tempWord = (d) => (d == null ? '' : Math.abs(d) < 0.3 ? t('hist.same') : d > 0 ? t('hist.warmer') : t('hist.cooler'))
  const rainWord = (d) => (d == null ? '' : Math.abs(d) < 1 ? t('hist.same') : d > 0 ? t('hist.wetter') : t('hist.drier'))

  return (
    <>
      <section className="card">
        <h2>{t('hist.today')}</h2>
        {hourly.diff != null && <p className="lead">{hourly.diff > 0.2 ? '🔼' : hourly.diff < -0.2 ? '🔽' : '≈'} {t('hist.todayL')}: <b>{sgnDTemp(hourly.diff)}</b> ({tempWord(hourly.diff)}) — {t('hist.yesterday')} {t('ov.todayRange')}: {Math.round(toTemp(hourly.ymax))}° → {Math.round(toTemp(hourly.tmax))}°</p>}
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={hourly.rows.map((r) => ({ ...r, yesterday: r.yesterday == null ? null : +toTemp(r.yesterday).toFixed(1), today: r.today == null ? null : +toTemp(r.today).toFixed(1) }))}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="h" {...ax} interval={2} />
            <YAxis {...ax} unit="°" width={40} domain={['auto', 'auto']} />
            <Tooltip {...tip} formatter={(v) => `${v}${tempLabel()}`} />
            <Legend />
            <Line dataKey="yesterday" name={t('hist.yesterday')} stroke={C.violet} strokeWidth={2} dot={false} type="monotone" strokeDasharray="5 4" />
            <Line dataKey="today" name={t('hist.todayL')} stroke={C.hot} strokeWidth={3} dot={false} type="monotone" />
          </LineChart>
        </ResponsiveContainer>
      </section>

      {err && <section className="card banner">{t('hist.err')}</section>}
      {!h && !err && <section className="card">{t('hist.loading')}</section>}
      {h && (
        <>
          <section className="card">
            <h2>{t('hist.week')}</h2>
            <p className="muted small">{dd(week.label[0])} – {dd(week.label[1])}</p>
            <Table w={week} cols={[{ key: 'prev', label: t('hist.prev') }, { key: 'lastYear', label: t('hist.lastYear') }]} />
          </section>
          <section className="card">
            <h2>{t('hist.month')}</h2>
            <p className="muted small">{dd(month.label[0])} – {dd(month.label[1])}</p>
            {month.lastYear.mean != null && month.now.mean != null && (
              <p className="lead">{t('hist.sumTemp', { n: month.now.n, d: `${sgnDTemp(month.now.mean - month.lastYear.mean)} ${tempWord(month.now.mean - month.lastYear.mean)}`, a: fmtTemp(month.now.mean, 1), b: fmtTemp(month.lastYear.mean, 1) })}
                {month.lastYear.rain != null && <> {t('hist.sumRain', { a: fmtRain(month.now.rain), b: fmtRain(month.lastYear.rain), d: rainWord(month.now.rain - month.lastYear.rain) })}</>}</p>
            )}
            <Table w={month} cols={[{ key: 'lastYear', label: t('hist.lastYear') }, { key: 'base5', label: t('hist.base5') }]} />
            <h3 className="sub">{t('hist.chartMonth')}</h3>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={h.series30.map((r) => ({ ...r, now: r.now == null ? null : +toTemp(r.now).toFixed(1), lastYear: r.lastYear == null ? null : +toTemp(r.lastYear).toFixed(1), base5: r.base5 == null ? null : +toTemp(r.base5).toFixed(1) }))}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="d" {...ax} tickFormatter={dd} interval={4} />
                <YAxis {...ax} unit="°" width={40} domain={['auto', 'auto']} />
                <Tooltip {...tip} labelFormatter={dd} formatter={(v) => `${v?.toFixed?.(1)}${tempLabel()}`} />
                <Legend />
                <Line dataKey="now" name={t('hist.thisPeriod')} stroke={C.hot} strokeWidth={3} dot={false} type="monotone" connectNulls />
                <Line dataKey="lastYear" name={t('hist.lastYear')} stroke={C.violet} strokeWidth={2} dot={false} type="monotone" strokeDasharray="5 4" connectNulls />
                <Line dataKey="base5" name={t('hist.base5')} stroke={C.teal} strokeWidth={2} dot={false} type="monotone" strokeDasharray="2 3" connectNulls />
              </LineChart>
            </ResponsiveContainer>
            <h3 className="sub">{t('hist.chartRain')}</h3>
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart data={h.series30.map((r) => ({ ...r, rain: rainNum(r.rain), rainLY: rainNum(r.rainLY) }))}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="d" {...ax} tickFormatter={dd} interval={4} />
                <YAxis {...ax} unit={` ${rainLabel()}`} width={60} />
                <Tooltip {...tip} labelFormatter={dd} />
                <Legend />
                <Bar dataKey="rain" name={t('hist.thisPeriod')} fill={C.cool} radius={[4, 4, 0, 0]} />
                <Line dataKey="rainLY" name={t('hist.lastYear')} stroke={C.violet} dot={false} strokeDasharray="5 4" type="monotone" connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </section>
          <p className="muted small">{t('hist.note', { one: fmtDTemp(1) })}</p>
        </>
      )}
    </>
  )
}
