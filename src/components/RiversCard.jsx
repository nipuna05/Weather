import { useState } from 'react'
import { t, useLang, fmtDate } from '../i18n'

const COLOR = { normal: '#22c55e', high: '#f59e0b', flood: '#f97316', severe: '#ef4444' }
const DMC_RIVER = 'https://www.dmc.gov.lk/index.php?option=com_dmcreports&view=reports&Itemid=277&report_type_id=6&lang=en'
const RANK = { severe: 3, flood: 2, high: 1, normal: 0 }

// River flow outlook for Sri Lanka (GloFAS model). Official gauge readings are linked, not reproduced.
export default function RiversCard({ rivers, isCity, place }) {
  useLang()
  const [all, setAll] = useState(false)
  if (rivers === null) return <section className="card"><h2>🌊 {t('rv.title')}</h2><p className="muted">{t('rv.err')}</p></section>
  const ok = (rivers || []).filter((r) => r.ok)
  if (!ok.length) return null
  const sorted = [...ok].sort((a, b) => RANK[b.level] - RANK[a.level] || a.d - b.d)
  const shown = all ? sorted : sorted.slice(0, isCity ? 5 : 8)
  const worst = sorted[0].level
  return (
    <section className="card rivers">
      <h2>🌊 {t('rv.title')}</h2>
      <p className="muted small">{worst === 'normal' ? t('rv.allNormal', { place }) : t('rv.someHigh')}</p>
      {shown.map((r) => {
        const max = r.t20 * 1.15, pct = (v) => Math.min(100, (v / max) * 100) + '%'
        return (
          <div key={r.id} className="rv-row">
            <div className="rv-head"><b>{r.river}</b> <small className="muted">{r.place}{isCity && r.d != null ? ` · ${t('news.away', { d: Math.round(r.d) })}` : ''}</small><span className="rv-badge" style={{ background: COLOR[r.level] }}>{t('rv.' + r.level)}</span></div>
            <div className="rv-bar" title={`${t('rv.now')} ${Math.round(r.now)} m³/s · ${t('rv.peak')} ${Math.round(r.peak)} m³/s`}>
              <span className="rv-fill" style={{ width: pct(r.now), background: COLOR[r.nowLevel] }} />
              <span className="rv-peak" style={{ left: pct(r.peak) }} />
              {[r.t2, r.t5, r.t20].map((v, i) => <span key={i} className="rv-mark" style={{ left: pct(v) }} />)}
            </div>
            <small className="muted">{t('rv.now')} {Math.round(r.now)} m³/s · {t('rv.trend.' + r.trend)} · {t('rv.peak')} {Math.round(r.peak)} m³/s {r.peak > r.now * 1.05 || r.level !== 'normal' ? `(${fmtDate(r.peakDate, { weekday: 'short', day: 'numeric', month: 'short' })})` : ''}</small>
          </div>
        )
      })}
      {sorted.length > shown.length && <button className="linkish" onClick={() => setAll(true)}>▸ {t('rv.showAll', { n: sorted.length })}</button>}
      <p className="muted small">{t('rv.explain')}</p>
      <div className="cov-links"><a className="btn-link" href={DMC_RIVER} target="_blank" rel="noreferrer">↗ {t('rv.official')}</a></div>
    </section>
  )
}
