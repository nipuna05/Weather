import { useEffect, useMemo, useState } from 'react'
import { ago, t } from '../i18n'
import { fetchEvents, fetchQuakeFeatures } from '../lib/mapdata'
import { buildUrgent } from '../lib/messages'
import { km } from '../lib/api'

// Pinned on every tab and every region: urgent events anywhere on Earth, with distance from the viewed place.
export default function GlobalUrgent({ center, label, tick, onShowMap }) {
  const [raw, setRaw] = useState(null), [open, setOpen] = useState(false)
  useEffect(() => { Promise.all([fetchEvents().catch(() => []), fetchQuakeFeatures().catch(() => [])]).then(([e, q]) => setRaw({ e, q })) }, [tick])
  const items = useMemo(() => (raw ? buildUrgent(raw.e, raw.q) : []).map((u) => ({ ...u, d: center ? km(center.lat, center.lon, u.lat, u.lon) : null })), [raw, center])
  if (!raw) return null
  if (!items.length) return <div className="urgent quiet">🌍 {t('gu.none')}</div>
  const row = (u) => (
    <span key={u.id} className={'u-item s' + u.sev}>{u.icon} <b>{u.title}</b>{u.where && <> — {u.where}</>}{u.d != null && <i> ({t('gu.away', { d: Math.round(u.d).toLocaleString(), place: label })})</i>}</span>
  )
  return (
    <section className="urgent" aria-label={t('gu.title')}>
      <button className="u-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="u-tag">🌍 {t('gu.title')} · {items.length}</span>
        <span className="u-ticker"><span className="u-track">{items.map(row)}{items.map((u) => row({ ...u, id: u.id + '-b' }))}</span></span>
        <span className="u-more">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="u-list">
          <p className="muted small">{t('gu.criteria')}</p>
          {items.map((u) => (
            <div key={u.id} className={'u-row s' + u.sev}>
              <div><b>{u.icon} {u.title}</b>{u.where && <> — <b>{u.where}</b></>}{u.d != null && <> ({t('gu.away', { d: Math.round(u.d).toLocaleString(), place: label })})</>}{u.text && <div className="small">{u.text}</div>}
                <small className="muted">{u.src} · {ago(u.time)}</small></div>
              <div className="u-act">
                <button className="chip" onClick={() => { onShowMap(u); setOpen(false) }}>🗺️ {t('gu.map')}</button>
                {u.url && <a className="chip" href={u.url} target="_blank" rel="noreferrer">↗</a>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
