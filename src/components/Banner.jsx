import { useState } from 'react'
import { t } from '../i18n'

// "Title — where it affects (distance from the viewed place)"
const bracket = (m, label) => (m.d != null ? ` (${t('gu.away', { d: Math.round(m.d).toLocaleString(), place: label })})` : m.kind === 'official' && !m.weak ? ` (${t('news.here', { place: label })})` : '')

// Local alert banner: severe messages for the viewed place/area, pinned above the tabs.
export default function Banner({ msgs, label, onView }) {
  const [dismissed, setDismissed] = useState('')
  if (!msgs.length) return null
  const sig = msgs.map((m) => m.id).join(',')
  if (dismissed === sig) return null
  const top = msgs[0].severity
  return (
    <div className={'banner-local ' + top} role="alert">
      <div className="bl-main">
        <b>🚨 {t('news.banner', { n: msgs.length, city: label })}</b>
        <ul>{msgs.slice(0, 3).map((m) => <li key={m.id}>{m.title}{!m.hazardNear && m.where ? ` — ${m.where}` : ''}{!m.hazardNear && bracket(m, label)}</li>)}</ul>
      </div>
      <div className="bl-act">
        <button className="chip on" onClick={onView}>{t('news.view')}</button>
        <button className="chip" onClick={() => setDismissed(sig)} aria-label={t('news.dismiss')}>✕</button>
      </div>
    </div>
  )
}
