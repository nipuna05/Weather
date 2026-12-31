import { useEffect, useState } from 'react'
import { t, useLang, fmtTime } from '../i18n'
import { analyseNowcast, fetchNowcast, HOURS } from '../lib/nowcast'
import { fmtRain } from '../lib/units'

// "Rain starts in 12 min" card: the question people check a weather app for most.
export default function Nowcast({ lat, lon }) {
  useLang()
  const [nc, setNc] = useState(null), [err, setErr] = useState(false)
  useEffect(() => {
    let off = false
    const go = () => fetchNowcast(lat, lon).then((d) => { if (!off) { setNc(d); setErr(false) } }).catch(() => { if (!off) setErr(true) })
    setNc(null); go()
    const id = setInterval(go, 300000)
    return () => { off = true; clearInterval(id) }
  }, [lat, lon])
  if (err && !nc) return <section className="card nowcast"><small className="muted">{t('nc.err')}</small></section>
  if (!nc) return null
  const a = analyseNowcast(nc)
  const lvl = a.level && t('nc.' + a.level)
  const head = a.state === 'raining'
    ? [`🌧️ ${t('nc.raining', { level: lvl })}`, a.min != null ? t('nc.stops', { min: a.min }) : t('nc.long', { h: HOURS })]
    : a.state === 'soon' ? [`🌦️ ${t('nc.starts', { min: a.min, level: lvl })}`, null]
    : [`☀️ ${t('nc.dry', { h: HOURS })}`, null]
  const max = Math.max(1, ...a.bars.map((b) => b.mm))
  return (
    <section className="card nowcast">
      <h2>{t('nc.title')}</h2>
      <p className="nc-head"><b>{head[0]}</b>{head[1] && <> · {head[1]}</>}</p>
      <div className="nc-bars" role="img" aria-label={t('nc.title')}>
        {a.bars.map((b, i) => <span key={i} className={'nc-bar' + (b.mm >= 0.1 ? ' wet' : '')} style={{ height: Math.max(4, Math.round((b.mm / max) * 100)) + '%' }} title={`${fmtTime(b.t, { hour: '2-digit', minute: '2-digit' })} · ${fmtRain(b.mm)}`} />)}
      </div>
      <div className="nc-axis"><span>{t('nc.now')}</span><span>+3 h</span></div>
      <small className="muted">{a.hires ? t('nc.hires') : t('nc.interp')}</small>
    </section>
  )
}
