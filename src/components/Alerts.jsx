import { useEffect, useState } from 'react'
import { fetchNws, fetchQuakes, km } from '../lib/api'

const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago` }

export default function Alerts({ loc, derived, tick }) {
  const [nws, setNws] = useState(null), [quakes, setQuakes] = useState(null)
  useEffect(() => { fetchNws(loc.lat, loc.lon).then(setNws).catch(() => setNws(null)) }, [loc, tick])
  useEffect(() => { fetchQuakes().then(setQuakes).catch(() => setQuakes([])) }, [tick])
  const near = (quakes ?? []).map((q) => ({ ...q, d: km(loc.lat, loc.lon, q.lat, q.lon) }))
  const top = near.slice(0, 6)
  const nearby = near.filter((q) => q.d < 500)

  return (
    <>
      <section className="card">
        <h2>🚨 Alerts for {loc.city}</h2>
        {nws?.length > 0 && nws.map((a) => (
          <div key={a.id} className={'alert ' + (a.severity === 'Extreme' || a.severity === 'Severe' ? 'extreme' : 'warning')}>
            <b>{a.event}</b> <span className="pill">Official · {a.sender}</span>
            <p>{a.headline}</p><small>{a.area}</small>
          </div>
        ))}
        {derived.length === 0 && !nws?.length && <div className="ok">✅ No weather warnings for the next 4 days based on forecast thresholds.</div>}
        {derived.map((a) => (
          <div key={a.id} className={'alert ' + a.severity}>
            <b>{a.icon} {a.title}</b> <span className="pill">{a.severity}</span> <span className="pill">{new Date(a.day + 'T12:00').toDateString()}</span>
            <p>{a.detail}</p>
            <small>{a.total > 1 ? `${a.agree} of ${a.total} sources reach the warning level${a.agree < a.total ? ' – sources disagree, treat as possible not certain' : ' – all agree'}. ` : ''}{a.tip}</small>
          </div>
        ))}
        <p className="muted small">Warnings marked "Official" come from a national weather service (currently US National Weather Service only; other countries' feeds are planned). Other warnings are calculated by this app from forecast thresholds and are not official government warnings. Follow your local authority in an emergency.</p>
      </section>
      <section className="card">
        <h2>🌋 Notices: significant earthquakes (M4.5+, last 24 h)</h2>
        <p className="muted small">Source: USGS. {nearby.length ? `${nearby.length} within 500 km of ${loc.city}.` : `None within 500 km of ${loc.city}.`}</p>
        {quakes == null ? <p className="muted">Loading…</p> : top.map((q) => (
          <a key={q.id} className="notice" href={q.url} target="_blank" rel="noreferrer">
            <span className={'mag m' + Math.min(7, Math.floor(q.mag))}>M{q.mag.toFixed(1)}</span>
            <span>{q.place}<small> · {ago(q.time)} · depth {Math.round(q.depth)} km · {Math.round(q.d)} km from {loc.city}</small></span>
          </a>
        ))}
      </section>
    </>
  )
}
