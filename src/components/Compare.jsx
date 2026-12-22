import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ax, tip, C } from './Charts'
import { THRESHOLDS } from '../lib/analysis'

const COLORS = [C.text, C.hot, C.cool, C.lime, C.pink, C.warm]

export default function Compare({ comparison, sources, main, nowIdx }) {
  const { rows, claims, fmt } = comparison
  const from = nowIdx, count = 72
  const data = main.hourly.time.slice(from, from + count).map((t, k) => {
    const o = { t }; sources.forEach((s) => { o[s.id] = s.temp[from + k] }); return o
  })
  return (
    <>
      <section className="card">
        <h2>Do the sources agree?</h2>
        <p className="muted">The same location, asked of {sources.length} independent forecast models/providers. Values flagged <span className="pill warn">differ</span> when
          sources are apart by ≥ {THRESHOLDS.temp}°C, ≥ {THRESHOLDS.precip} mm rain or ≥ {THRESHOLDS.wind} km/h wind. Daily values are computed the same way from each source's hourly data.</p>
        {claims.length === 0
          ? <div className="ok">✅ All sources are within tolerance of each other right now.</div>
          : <ul className="claims">{claims.map((c, i) => <li key={i}>⚠️ {c.text}</li>)}</ul>}
      </section>
      <section className="card scroll">
        <table className="cmp">
          <thead><tr><th>Measure</th>{sources.map((s) => <th key={s.id} title={s.note}>{s.label}</th>)}<th>Middle</th><th>Spread</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className={r.disagree ? 'dis' : ''}>
                <td>{r.label}</td>
                {r.cells.map((c) => <td key={c.src.id}>{fmt(c.v, r.unit, r.digits)}</td>)}
                <td><b>{fmt(r.median, r.unit, r.digits)}</b></td>
                <td>{r.spread == null ? '–' : <span className={'pill ' + (r.disagree ? 'warn' : 'good')}>{r.disagree ? 'differ ' : 'agree '}{fmt(r.spread, r.unit, r.digits)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2>Next 72 h temperature, by source</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="t" {...ax} tickFormatter={(t) => t.slice(5, 10) + ' ' + t.slice(11, 13) + 'h'} interval={11} />
            <YAxis {...ax} unit="°" width={40} domain={['auto', 'auto']} />
            <Tooltip {...tip} />
            <Legend />
            {sources.map((s, i) => <Line key={s.id} dataKey={s.id} name={s.label} stroke={COLORS[i % COLORS.length]} dot={false} strokeWidth={s.id === 'best' ? 3 : 2} strokeDasharray={s.id === 'metno' ? '5 3' : undefined} connectNulls={false} type="monotone" />)}
          </LineChart>
        </ResponsiveContainer>
        <p className="muted small">"Current" conditions are model analysis, not a thermometer reading: no free source gives a real station reading for every place on Earth. The more sources agree, the more you can trust the number.</p>
      </section>
    </>
  )
}
