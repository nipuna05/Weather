import { useEffect, useState } from 'react'
import { fmtDate, t, useLang } from '../i18n'
import { fetchTrack } from '../lib/outlook'
import { fmtDTemp, fmtRain } from '../lib/units'

const dd = (s) => fmtDate(s + 'T12:00', { day: 'numeric', month: 'short' })

// "How accurate were we here?": yesterday's forecast vs what happened, last ~30 days.
export default function TrackRecord({ lat, lon }) {
  useLang()
  const [r, setR] = useState(undefined)
  useEffect(() => { let off = false; setR(undefined); fetchTrack(lat, lon).then((d) => !off && setR(d)).catch(() => !off && setR(null)); return () => { off = true } }, [lat, lon])
  if (r === undefined) return null
  if (r === null) return <section className="card"><small className="muted">{t('trk.err')}</small></section>
  return (
    <section className="card track">
      <h2>🎯 {t('trk.title')}</h2>
      <div className="stat-row">
        <div className="stat"><small>{t('trk.tempLabel')}</small><b>±{fmtDTemp(r.maeTemp)}</b><em>{t('trk.within2', { w: r.within2, two: fmtDTemp(2) })}</em></div>
        <div className="stat"><small>{t('trk.rainLabel')}</small><b>{r.rainRight}%</b><em>{t('trk.rainRight')}</em></div>
      </div>
      <p>{t('trk.temp', { mae: fmtDTemp(r.maeTemp), w: r.within2, two: fmtDTemp(2) })}{Math.abs(r.bias) >= 0.5 && <> {t(r.bias > 0 ? 'trk.warm' : 'trk.cool', { b: fmtDTemp(Math.abs(r.bias)) })}</>}</p>
      <p>{r.rainDays > 0 ? t('trk.rain', { caught: r.rainCaught, days: r.rainDays, fa: r.falseAlarms, one: fmtRain(1, 0) }) : t('trk.rainNone', { fa: r.falseAlarms, one: fmtRain(1, 0) })}</p>
      <small className="muted">{t('trk.note', { n: r.n, from: dd(r.from), to: dd(r.to) })}</small>
    </section>
  )
}
