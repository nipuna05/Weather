import { useMemo } from 'react'
import { t, useLang } from '../i18n'
import { dayGuide } from '../lib/dayguide'
import { fmtRain } from '../lib/units'

const WEAR = { raincoat: '🧥', umbrella: '☂️', coat: '🧥', layer: '🧶', light: '👕', water: '💧', hat: '🧢', sunscreen: '🧴', windbreaker: '🌬️' }

// "Best time to go out", what to wear, UV burn time, sunrise/sunset: all from the hourly forecast already loaded.
export default function DayGuide({ main, tick }) {
  useLang()
  const g = useMemo(() => { try { return dayGuide(main, Date.now()) } catch { return null } }, [main, tick])
  if (!g) return null
  return (
    <section className="card dayguide">
      <h2>🧭 {t('dg.title')}</h2>
      {g.best
        ? <p className="dg-best"><b>🕒 {t('dg.best.' + g.bestDay, { from: g.best.startLocal, to: g.best.endLocal })}</b><br /><small className="muted">{t('dg.best.why')}</small></p>
        : <p className="dg-best"><b>🕒 {t('dg.best.none')}</b></p>}
      {g.wet && <p>🌧️ {t('dg.wet', { from: g.wet.from, to: g.wet.to, mm: fmtRain(g.wet.mm) })}</p>}
      {g.sun && <p>🌅 {t('dg.sun', { rise: g.sun.rise, set: g.sun.set })}</p>}
      {g.uv && <p>☀️ {t('dg.uv', { peak: g.uv.peak, at: g.uv.at, lvl: t('dg.uv.' + g.uv.level) })}{g.uv.burnMin != null && g.uv.peak >= 3 && <> {t('dg.burn', { min: g.uv.burnMin })}</>}</p>}
      <div className="dg-wear"><b>{t('dg.wear')}</b>{g.wear.length ? g.wear.map((w) => <span key={w} className="pill">{WEAR[w]} {t('dg.w.' + w)}</span>) : <span className="muted"> {t('dg.w.none')}</span>}</div>
      <small className="muted">{t('dg.note')}</small>
    </section>
  )
}
