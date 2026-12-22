import { useEffect, useMemo, useState } from 'react'
import { ago, t } from '../i18n'
import { fetchEvents, fetchQuakeFeatures, fetchStormAlerts, fetchSpace } from '../lib/mapdata'
import { buildUrgent } from '../lib/messages'
import { fetchVolcanoAlerts } from '../lib/volcano'
import { fetchHaze } from '../lib/haze'
import { km } from '../lib/api'

// Pinned on every tab and every region: urgent events anywhere on Earth, with distance from the viewed place.
export default function GlobalUrgent({ center, label, tick, onShowMap, local }) {
  const [raw, setRaw] = useState(null), [open, setOpen] = useState(false), [haze, setHaze] = useState(null)
  useEffect(() => { let live = true; setHaze(null); if (center) fetchHaze(center.lat, center.lon).then((h) => live && setHaze(h)); return () => { live = false } }, [center?.lat, center?.lon, tick])
  useEffect(() => { Promise.all([fetchEvents().catch(() => []), fetchQuakeFeatures().catch(() => []), fetchStormAlerts().catch(() => []), fetchSpace().catch(() => []), fetchVolcanoAlerts().catch(() => ({ items: [], failed: ['all'] }))]).then(([e, q, s, sp, vo]) => setRaw({ e, q, s, sp, vo: vo.items })) }, [tick])
  const items = useMemo(() => (raw ? buildUrgent(raw.e, raw.q, { center, storms: raw.s, space: raw.sp, volcanoes: raw.vo, local, haze, label }) : []).map((u) => ({ ...u, d: u.d ?? (center && u.lat != null ? km(center.lat, center.lon, u.lat, u.lon) : null) })), [raw, center, local, haze, label])
  if (!raw) return null
  if (!items.length) return <div className="urgent quiet">🌍 {t('gu.none')}</div>
  const row = (u) => (
    <span key={u.id} className={'u-item s' + u.sev}>{u.icon} <b>{u.title}</b>{u.where && <> — {u.where}</>}{u.d != null && <i> ({t('gu.away', { d: Math.round(u.d).toLocaleString(), place: label })})</i>}</span>
  )
  return (
    <section className="urgent" aria-label={t('gu.title')}>
      <button className="u-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="u-tag">🌍 {t('gu.title')} · {items.length}</span>
        <span className="u-ticker"><span className="u-track">{items.map(row)}</span></span>
        <span className="u-more">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="u-list">
          <p className="muted small">{t('gu.criteria')} {t('gu.criteria2')}</p>
          {items.map((u) => (
            <div key={u.id} className={'u-row s' + u.sev}>
              <div><b>{u.icon} {u.title}</b>{u.where && <> — <b>{u.where}</b></>}{u.d != null && <> ({t('gu.away', { d: Math.round(u.d).toLocaleString(), place: label })})</>}{u.text && <div className="small">{u.text}</div>}
                <small className="muted">{u.src}{!u.future && <> · {ago(u.time)}</>}</small></div>
              <div className="u-act">
                {u.lat != null && <button className="chip" onClick={() => { onShowMap(u); setOpen(false) }}>🗺️ {t('gu.map')}</button>}
                {u.url && <a className="chip" href={u.url} target="_blank" rel="noreferrer">↗</a>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
