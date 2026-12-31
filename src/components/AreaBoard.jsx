import { useEffect, useMemo, useState } from 'react'
import { fmtRain, fmtTemp, fmtWind, rainLabel, rainNum, tempLabel, toTemp, toWind, windLabel } from '../lib/units'
import { fetchAreaWeather } from '../lib/api'
import { wmo } from '../lib/codes'
import { cityName, fmtNum, placeName, t, useLang } from '../i18n'
import { fogClass } from '../lib/mapdata'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ax, tip, C } from './Charts'

const BOARDS = [
  { key: 'temperature_2m', title: 'tr.hot', unit: '°C', temp: true, color: C.hot, sort: -1 },
  { key: 'temperature_2m', title: 'tr.cold', unit: '°C', temp: true, color: C.cool, sort: 1 },
  { key: 'wind_speed_10m', title: 'tr.wind', unit: ' km/h', wind: true, color: C.teal, sort: -1 },
  { key: 'precipitation', title: 'tr.rain', unit: ' mm', rain: true, color: C.blue, sort: -1 },
]

// Live table + rankings for every tracked city in the chosen area. Numbers are for these cities only.
export default function AreaBoard({ cities, tick, onPick, onData }) {
  useLang()
  const [rows, setRows] = useState(null), [err, setErr] = useState(false)
  const ids = cities.map((c) => c.id).join('|')
  useEffect(() => { setRows(null) }, [ids])
  useEffect(() => {
    let off = false
    fetchAreaWeather(cities).then((r) => { if (!off) { setRows(r); setErr(false); onData?.(r) } }).catch(() => !off && setErr(true))
    return () => { off = true }
  }, [ids, tick]) // eslint-disable-line
  const stats = useMemo(() => {
    if (!rows?.length) return null
    const by = (k, dir) => [...rows].sort((a, b) => dir * (b[k] - a[k]))[0]
    return { avg: rows.reduce((a, r) => a + r.temperature_2m, 0) / rows.length, hot: by('temperature_2m', 1), cold: by('temperature_2m', -1), wet: by('rainSum', 1) }
  }, [rows])
  if (err) return <section className="card">{t('tr.err')}</section>
  if (!rows) return <section className="card">{t('tr.loading')}</section>
  const foggy = rows.map((r) => ({ r, c: fogClass(r.vis, r.relative_humidity_2m, r.weather_code) })).filter((x) => x.c)
  return (
    <>
      <section className="card">
        <h2>{t('ar.cities')} · {rows.length}</h2>
        <div className="stat-row">
          <div className="stat"><small>{t('ar.avg')}</small><b>{fmtTemp(stats.avg, 1)}</b></div>
          <div className="stat"><small>{t('ov.hottest')}</small><b>{cityName(stats.hot.city, stats.hot.country)} {Math.round(toTemp(stats.hot.temperature_2m))}°</b></div>
          <div className="stat"><small>{t('ov.coolest')}</small><b>{cityName(stats.cold.city, stats.cold.country)} {Math.round(toTemp(stats.cold.temperature_2m))}°</b></div>
        </div>
        <p className="muted small">{t('ar.note', { n: rows.length })} {t('ar.pick')}</p>
        {foggy.length > 0 && <div className="banner">🌫️ {t('map.affected')}: {foggy.map(({ r, c }) => `${cityName(r.city, r.country)} (${t('fog.' + c.id)}, ${c.km.toFixed(1)} km)`).join(' · ')}</div>}
        <div className="scroll">
          <table className="cmp areat">
            <thead><tr><th></th><th>{t('ov.city')}</th><th>{t('ar.now')}</th><th>{t('ar.hi')} / {t('ar.lo')}</th><th>{t('ar.rain')}</th><th>{t('hero.wind')}</th></tr></thead>
            <tbody>
              {[...rows].sort((a, b) => b.temperature_2m - a.temperature_2m).map((r) => (
                <tr key={r.id} onClick={() => onPick(r)} className="clickrow" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onPick(r)}>
                  <td>{wmo(r.weather_code)[0]}</td>
                  <td>{cityName(r.city, r.country)}<small className="muted"> {r.state ? placeName('state', r.state) : ''}</small></td>
                  <td><b>{Math.round(toTemp(r.temperature_2m))}°</b></td>
                  <td>{Math.round(toTemp(r.hi))}° / {Math.round(toTemp(r.lo))}°</td>
                  <td>{r.rainProb ?? 0}% · {fmtRain(r.rainSum ?? 0)}</td>
                  <td>{fmtWind(r.wind_speed_10m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {rows.length >= 4 && (
        <div className="grid2">
          {BOARDS.map((b) => {
            const top = [...rows].filter((r) => r[b.key] != null).sort((x, y) => b.sort * (x[b.key] - y[b.key])).slice(0, 8).map((r) => ({ name: cityName(r.city, r.country), v: b.wind ? +toWind(r[b.key]).toFixed(1) : b.temp ? +toTemp(r[b.key]).toFixed(1) : b.rain ? rainNum(r[b.key]) : r[b.key], r }))
            return (
              <section className="card" key={b.title}>
                <h2>{t(b.title)}</h2>
                <ResponsiveContainer width="100%" height={Math.max(150, top.length * 32)}>
                  <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid stroke={C.grid} horizontal={false} />
                    <XAxis type="number" {...ax} />
                    <YAxis type="category" dataKey="name" {...ax} width={100} />
                    <Tooltip {...tip} formatter={(v) => `${v}${b.wind ? ' ' + windLabel() : b.temp ? tempLabel() : b.rain ? ' ' + rainLabel() : b.unit}`} cursor={{ fill: '#ffffff10' }} />
                    <Bar dataKey="v" fill={b.color} radius={[0, 6, 6, 0]} onClick={(d) => onPick(d.r)} cursor="pointer" />
                  </BarChart>
                </ResponsiveContainer>
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
