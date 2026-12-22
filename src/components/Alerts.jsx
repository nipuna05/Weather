import { useEffect, useState } from 'react'
import { fetchQuakes, km } from '../lib/api'
import { fetchHazards, fetchOfficial } from '../lib/warnings'

const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago` }
const until = (t) => (t ? ' · until ' + new Date(t).toLocaleString() : '')

export default function Alerts({ loc, derived, tick }) {
  const [off, setOff] = useState(null), [haz, setHaz] = useState(null), [quakes, setQuakes] = useState(null)
  useEffect(() => { fetchOfficial(loc.lat, loc.lon).then(setOff).catch(() => setOff({ alerts: [], status: [], feeds: [] })) }, [loc, tick])
  useEffect(() => { fetchHazards(loc.lat, loc.lon).then(setHaz).catch(() => setHaz({ items: [], ok: {} })) }, [loc, tick])
  useEffect(() => { fetchQuakes().then(setQuakes).catch(() => setQuakes([])) }, [tick])
  const near = (quakes ?? []).map((q) => ({ ...q, d: km(loc.lat, loc.lon, q.lat, q.lon) }))
  const nearby = near.filter((q) => q.d < 500)
  const covered = off && off.status.length > 0
  const failed = off?.status.filter((s) => !s.ok) ?? []

  return (
    <>
      <section className="card">
        <h2>🏛️ Official warnings for {loc.city}</h2>
        {!off ? <p className="muted">Checking national weather services…</p> : (
          <>
            {off.alerts.map((a) => (
              <div key={a.id} className={'alert ' + a.severity}>
                <b>{a.title}</b> <span className="pill">Official · {a.source}</span>
                <p>{a.text}</p><small>{a.area}{until(a.until)}</small>
              </div>
            ))}
            {covered && off.alerts.length === 0 && failed.length === 0 && <div className="ok">✅ {off.status.map((s) => s.agency).join(', ')} report no active warnings for this point.</div>}
            {failed.length > 0 && <div className="banner">Could not reach: {failed.map((s) => s.agency).join(', ')}. This is NOT the same as "no warnings".</div>}
            {!covered && (
              <div className="banner">
                No official warning feed is connected for this location yet. Live feeds currently cover the <b>United States, Canada and Norway</b>.
                Check your national service, or the <a href="https://severeweather.wmo.int" target="_blank" rel="noreferrer">WMO Severe Weather Information Centre</a>
                {' '}(and <a href="https://meteoalarm.org" target="_blank" rel="noreferrer">MeteoAlarm</a> for Europe). MeteoAlarm blocks direct browser access, so it needs a server proxy to be built in.
              </div>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>📊 Forecast-based warnings (calculated by this app)</h2>
        {derived.length === 0 && <div className="ok">✅ No thresholds exceeded in the next 4 days.</div>}
        {derived.map((a) => (
          <div key={a.id} className={'alert ' + a.severity}>
            <b>{a.icon} {a.title}</b> <span className="pill">{a.severity}</span> <span className="pill">{new Date(a.day + 'T12:00').toDateString()}</span>
            <p>{a.detail}</p>
            <small>{a.total > 1 ? `${a.agree} of ${a.total} sources reach the warning level${a.agree < a.total ? ' – sources disagree, treat as possible not certain' : ' – all agree'}. ` : ''}{a.tip}</small>
          </div>
        ))}
        <p className="muted small">These are not government warnings. Follow your local authority in an emergency.</p>
      </section>

      <section className="card">
        <h2>🌍 Nearby hazards & news notices</h2>
        <p className="muted small">GDACS (UN/EU disaster alerts) and NASA EONET: events within ~400 km, plus orange/red GDACS events within 1,500 km. Not official warnings for your city.</p>
        {haz == null ? <p className="muted">Loading…</p> : haz.items.length === 0 ? <div className="ok">✅ No active events nearby.{(!haz.ok.gdacs || !haz.ok.eonet) && ' (Some hazard sources could not be reached.)'}</div>
          : haz.items.slice(0, 12).map((h) => (
            <a key={h.id} className="notice" href={h.url} target="_blank" rel="noreferrer">
              <span className={'mag ' + (h.level === 'Red' ? 'm6' : h.level === 'Orange' ? 'm5' : '')}>{h.kind}</span>
              <span>{h.title}<small> · {h.source}{h.level ? ' · ' + h.level + ' alert' : ''}{h.text ? ' · ' + h.text : ''} · {Math.round(h.d)} km away</small></span>
            </a>
          ))}
      </section>

      <section className="card">
        <h2>🌋 Significant earthquakes (M4.5+, last 24 h)</h2>
        <p className="muted small">Source: USGS. {nearby.length ? `${nearby.length} within 500 km of ${loc.city}.` : `None within 500 km of ${loc.city}.`}</p>
        {quakes == null ? <p className="muted">Loading…</p> : near.slice(0, 6).map((q) => (
          <a key={q.id} className="notice" href={q.url} target="_blank" rel="noreferrer">
            <span className={'mag m' + Math.min(7, Math.floor(q.mag))}>M{q.mag.toFixed(1)}</span>
            <span>{q.place}<small> · {ago(q.time)} · depth {Math.round(q.depth)} km · {Math.round(q.d)} km from {loc.city}</small></span>
          </a>
        ))}
      </section>
    </>
  )
}
