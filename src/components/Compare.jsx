import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ax, tip, C } from './Charts'
import { fmtDTemp, fmtRain, fmtWind, toTemp } from '../lib/units'
import { THRESHOLDS, srcLabel } from '../lib/analysis'
import { t, useLang } from '../i18n'

const COLORS = [C.text, C.hot, C.cool, C.lime, C.pink, C.warm]

export default function Compare({ comparison, sources, main, nowIdx }) {
  useLang()
  const { rows, claims, fmt } = comparison
  const from = nowIdx, count = 72
  const data = main.hourly.time.slice(from, from + count).map((x, k) => { const o = { t: x }; sources.forEach((s) => { const v = s.temp[from + k]; o[s.id] = v == null ? null : +toTemp(v).toFixed(1) }); return o })
  return (
    <>
      <section className="card">
        <h2>{t('cmp.title')}</h2>
        <p className="muted">{t('cmp.intro', { n: sources.length, t: fmtDTemp(THRESHOLDS.temp), p: fmtRain(THRESHOLDS.precip, 0), w: fmtWind(THRESHOLDS.wind) })}</p>
        {claims.length === 0 ? <div className="ok">{t('cmp.allok')}</div> : <ul className="claims">{claims.map((c, i) => <li key={i}>⚠️ {c.text}</li>)}</ul>}
      </section>
      <section className="card scroll">
        <table className="cmp">
          <thead><tr><th>{t('cmp.measure')}</th>{sources.map((s) => <th key={s.id} title={s.note}>{srcLabel(s)}</th>)}<th>{t('cmp.middle')}</th><th>{t('cmp.spread')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className={r.disagree ? 'dis' : ''}>
                <td>{r.label}</td>
                {r.cells.map((c) => <td key={c.src.id}>{fmt(c.v, r.unit, r.digits)}</td>)}
                <td><b>{fmt(r.median, r.unit, r.digits)}</b></td>
                <td>{r.spread == null ? '–' : <span className={'pill ' + (r.disagree ? 'warn' : 'good')}>{r.disagree ? t('cmp.differ') : t('cmp.agree')} {fmt(r.spread, r.unit, r.digits, true)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2>{t('cmp.chart')}</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="t" {...ax} tickFormatter={(x) => x.slice(5, 10) + ' ' + x.slice(11, 13) + 'h'} interval={11} />
            <YAxis {...ax} unit="°" width={40} domain={['auto', 'auto']} />
            <Tooltip {...tip} />
            <Legend />
            {sources.map((s, i) => <Line key={s.id} dataKey={s.id} name={srcLabel(s)} stroke={COLORS[i % COLORS.length]} dot={false} strokeWidth={s.id === 'best' ? 3 : 2} strokeDasharray={s.id === 'metno' ? '5 3' : undefined} type="monotone" />)}
          </LineChart>
        </ResponsiveContainer>
        <p className="muted small">{t('cmp.foot')}</p>
      </section>
    </>
  )
}
