import { useEffect, useRef, useState } from 'react'
import { CITIES } from '../data/cities'
import { fetchCurrentMany } from '../lib/api'
import { wmo } from '../lib/codes'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ax, tip, C } from './Charts'

const BOARDS = [
  { key: 'temperature_2m', title: '🔥 Hottest now', unit: '°C', color: C.hot, sort: -1 },
  { key: 'temperature_2m', title: '🥶 Coldest now', unit: '°C', color: C.cool, sort: 1 },
  { key: 'wind_speed_10m', title: '💨 Windiest now', unit: ' km/h', color: C.teal, sort: -1 },
  { key: 'precipitation', title: '🌧️ Wettest now', unit: ' mm', color: C.blue, sort: -1 },
]

export default function Trending({ tick, onPick }) {
  const [rows, setRows] = useState(null)
  const prev = useRef({})
  const [err, setErr] = useState(false)
  useEffect(() => {
    fetchCurrentMany(CITIES).then((r) => {
      setRows(r.map((x) => ({ ...x, prevT: prev.current[x.id] })))
      prev.current = Object.fromEntries(r.map((x) => [x.id, x.temperature_2m]))
      setErr(false)
    }).catch(() => setErr(true))
  }, [tick])
  const views = JSON.parse(localStorage.getItem('views') || '{}')
  const popular = Object.entries(views).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ c: CITIES.find((c) => c.id === id), n })).filter((x) => x.c)
  if (err) return <section className="card">Could not load worldwide data. Will retry automatically.</section>
  if (!rows) return <section className="card">Loading the world…</section>
  return (
    <>
      <div className="grid2">
        {BOARDS.map((b) => {
          const top = [...rows].filter((r) => r[b.key] != null).sort((x, y) => b.sort * (y[b.key] - x[b.key]) * -1).slice(0, 8)
            .map((r) => ({ name: r.city, v: r[b.key], r }))
          return (
            <section className="card" key={b.title}>
              <h2>{b.title}</h2>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid stroke={C.grid} horizontal={false} />
                  <XAxis type="number" {...ax} unit={b.unit.trim() === '°C' ? '°' : ''} />
                  <YAxis type="category" dataKey="name" {...ax} width={90} />
                  <Tooltip {...tip} formatter={(v) => `${v}${b.unit}`} cursor={{ fill: '#ffffff10' }} />
                  <Bar dataKey="v" fill={b.color} radius={[0, 6, 6, 0]} onClick={(d) => onPick(d.r)} cursor="pointer" />
                </BarChart>
              </ResponsiveContainer>
            </section>
          )
        })}
      </div>
      <section className="card">
        <h2>🌐 Live world board</h2>
        <div className="board">
          {[...rows].sort((a, b) => b.temperature_2m - a.temperature_2m).map((r) => {
            const d = r.prevT != null ? r.temperature_2m - r.prevT : 0
            return (
              <button key={r.id} className="tile" onClick={() => onPick(r)}>
                <span>{wmo(r.weather_code)[0]}</span><b>{r.city}</b><small>{r.country}</small>
                <strong>{r.temperature_2m.toFixed(0)}°{d !== 0 && <em className={d > 0 ? 'up' : 'dn'}>{d > 0 ? '▲' : '▼'}</em>}</strong>
              </button>
            )
          })}
        </div>
      </section>
      <section className="card">
        <h2>⭐ Most viewed on this device</h2>
        {popular.length === 0 ? <p className="muted">Open some locations and your most-viewed ones appear here.</p>
          : <div className="chips">{popular.map(({ c, n }) => <button className="chip" key={c.id} onClick={() => onPick(c)}>{c.city} · {n}×</button>)}</div>}
      </section>
    </>
  )
}
