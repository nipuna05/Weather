import { useEffect, useState } from 'react'
import { t, useLang, getLang, fmtDate } from '../i18n'
import { APP_VERSION, cached, fetchUpdates, isNewer, markSeen, pickLang } from '../lib/updates'

// Mobile app only: what's new in each version, and an "update available" prompt.
export default function Updates({ onSeen }) {
  useLang()
  const [d, setD] = useState(cached)
  const [state, setState] = useState('loading')
  useEffect(() => {
    let off = false
    fetchUpdates().then((x) => { if (!off) { setD(x); setState('ok'); markSeen(x); onSeen?.(x) } }).catch(() => { if (!off) { setState('offline'); markSeen(cached()); onSeen?.(cached()) } })
    return () => { off = true }
  }, []) // eslint-disable-line
  const lang = getLang()
  const latest = d?.latest?.version
  const newer = latest && isNewer(latest, APP_VERSION)
  return (
    <>
      <section className="card">
        <h2>{t('upd.title')}</h2>
        <p className="muted small">{t('upd.current', { v: APP_VERSION })}{state === 'offline' && ' · ' + t('upd.offline')}</p>
        {state === 'loading' && !d && <p>{t('upd.loading')}</p>}
        {d && (newer
          ? <div className="cov-links"><b>{t('upd.available', { v: latest })}</b><a className="btn-link" href={d.latest.apk} target="_blank" rel="noreferrer">⬇ {t('upd.download')}</a></div>
          : <p>✅ {t('upd.uptodate')}</p>)}
      </section>
      {(d?.releases || []).map((r) => (
        <section className="card" key={r.version}>
          <h2>v{r.version} <small className="muted">{r.date && fmtDate(r.date)}</small></h2>
          <p><b>{pickLang(r.title, lang)}</b></p>
          <ul>{(pickLang(r.notes, lang) || []).map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      ))}
      {!d && state === 'offline' && <section className="card"><p>{t('upd.none')}</p></section>}
    </>
  )
}
