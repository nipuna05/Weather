import { t, useLang, fmtDate } from '../i18n'
import { fmtDTemp } from '../lib/units'

const DOT = { high: '#22c55e', medium: '#f59e0b', low: '#ef4444' }
// One chip per day (days 1-7 compare independent models); wording is derived from the actual model disagreement.
export default function Confidence({ days }) {
  useLang()
  const known = days.filter((d) => d.level)
  if (!known.length) return null
  const firstLow = known.find((d) => d.level === 'low'), firstMed = known.find((d) => d.level !== 'high')
  const day = (d) => fmtDate(d.date, { weekday: 'long' })
  const why = (d) => d.reason && t('conf.r.' + d.reason.k, { sp: d.reason.sp == null ? '' : fmtDTemp(d.reason.sp) })
  const summary = !firstMed ? t('conf.allHigh', { n: known.length })
    : firstMed === known[0] ? t('conf.startsLow', { day: day(firstMed), why: why(firstMed) })
    : t('conf.until', { day: day(known[known.indexOf(firstMed) - 1]), next: day(firstLow ?? firstMed), why: why(firstLow ?? firstMed) })
  return (
    <section className="card confidence">
      <h2>{t('conf.title')}</h2>
      <div className="conf-days">
        {days.map((d) => d.level && <div key={d.date} className="conf-day" title={d.reason ? why(d) : t('conf.high')}><span className="conf-dot" style={{ background: DOT[d.level] }} /><b>{fmtDate(d.date, { weekday: 'short' })}</b><small>{t('conf.' + d.level)}</small></div>)}
        <div className="conf-day" title={t('conf.single')}><span className="conf-dot" style={{ background: '#64748b' }} /><b>8–16</b><small>{t('conf.rough')}</small></div>
      </div>
      <p>{summary}</p>
      <small className="muted">{t('conf.note', { n: known[0].n })} {t('conf.single')}</small>
    </section>
  )
}
