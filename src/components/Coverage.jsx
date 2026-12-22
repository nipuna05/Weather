import { useState } from 'react'
import { t } from '../i18n'
import { EUROPE, NATIONAL, WMO } from '../lib/places'
import { OFFICIAL } from '../lib/warnings'

// Shown when no live official feed covers the place: short, actionable, technical detail folded away.
export default function Coverage({ place, country, continent, lat, onCoverage }) {
  const [why, setWhy] = useState(false)
  const links = [...(NATIONAL[country] ?? []), ...(continent === 'Europe' ? [EUROPE] : []), WMO]
  return (
    <div className="coverage">
      <div className="cov-head"><span className="cov-ico">🛈</span><b>{t('cov.title', { place })}</b></div>
      <p>{t('cov.short')}</p>
      <div className="cov-links">
        {links.map((l) => <a key={l.url} className="btn-link" href={l.url} target="_blank" rel="noreferrer">↗ {l.url === WMO.url ? t('cov.wmo') : t('cov.open', { name: l.name })}</a>)}
      </div>
      {onCoverage && <button className="linkish" onClick={onCoverage}>🧭 {t('cvg.open')}</button>}
      <button className="linkish" onClick={() => setWhy(!why)} aria-expanded={why}>{why ? '▾' : '▸'} {t('cov.why')}</button>
      {why && <p className="muted small">{t('cov.whyText')} {OFFICIAL.map((f) => f.country).join(', ')}.</p>}
    </div>
  )
}
