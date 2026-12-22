import { useMemo, useState } from 'react'
import { fmtDateTime, t } from '../i18n'
import { whenText } from '../lib/messages'
import Coverage from './Coverage'

const FILTERS = ['all', 'around', 'official', 'forecast', 'hazard', 'quake']
const match = (m, k) => (k === 'all' ? true : k === 'around' ? !!m.near : m.kind === k)
const ICON = { official: '🏛️', forecast: '📊', hazard: '🌍', quake: '🌋' }

function Card({ m, onShare }) {
  const [open, setOpen] = useState(false)
  const long = (m.text?.length ?? 0) > 160 || m.extra
  return (
    <article className={'msg ' + m.severity}>
      <header>
        <span className="m-ico">{ICON[m.kind]}</span>
        <b>{m.title}</b>
        <span className={'pill sev ' + m.severity}>{t('sev.' + m.severity)}</span>
        {m.kind === 'official' && <span className="pill">{t('news.official')}</span>}
        {(m.unconfirmed || m.weak) && <span className="pill warn">{t('near.pill')}</span>}
      </header>
      {m.text && <p className={open ? '' : 'clamp'}>{m.text}</p>}
      {open && m.extra && <p className="extra">{m.extra}</p>}
      <footer>
        <small className="muted">{m.source}{m.where || m.area ? ' · ' + (m.where || m.area) : ''}{m.d != null ? ' · ' + t('news.away', { d: Math.round(m.d).toLocaleString() }) : ''}{whenText(m) ? ' · ' + whenText(m) : ''}{m.until ? ' · ' + t('news.until', { t: fmtDateTime(m.until) }) : ''}</small>
        <span>
          {long && <button className="linkish" onClick={() => setOpen(!open)}>{open ? t('news.less') : t('news.more')}</button>}
          {m.url && <a className="linkish" href={m.url} target="_blank" rel="noreferrer">↗</a>}
          <button className="linkish" onClick={() => onShare(m)} aria-label={t('share.btn')}>{t('share.btn')}</button>
        </span>
      </footer>
    </article>
  )
}

export default function News({ msgs, official, loaded, place, country, continent, lat, isArea, areaKm, onShare, onCoverage }) {
  const [f, setF] = useState('all')
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((k) => [k, msgs.filter((m) => match(m, k)).length])), [msgs])
  const shown = msgs.filter((m) => match(m, f))
  const covered = official && official.status.length > 0
  const failed = official?.status.filter((s) => !s.ok) ?? []
  return (
    <>
      <section className="card">
        <h2>{t('news.title')}</h2>
        {isArea && <p className="muted small">{t('news.area', { km: Math.round(areaKm / 10) * 10 })}</p>}
        <div className="chips filt" role="tablist">
          {FILTERS.map((k) => <button key={k} role="tab" aria-selected={f === k} className={'chip ' + (f === k ? 'on' : '')} onClick={() => setF(k)}>{t('news.f.' + k, { c: country || place })} <span className="cnt">{counts[k]}</span></button>)}
        </div>

        {!loaded ? <p className="muted">{t('news.checking')}</p> : shown.length === 0
          ? <div className="ok">{t('news.none', { city: place })}</div>
          : shown.map((m) => <Card key={m.id} m={m} onShare={onShare} />)}

        {loaded && covered && failed.length === 0 && !msgs.some((m) => m.kind === 'official') && <div className="ok">✅ {t('news.allclear', { list: official.status.map((s) => s.agency).join(', ') })}</div>}
        {failed.length > 0 && <div className="banner">{t('news.failed', { list: failed.map((s) => s.agency).join(', ') })}</div>}
      </section>
      {loaded && !covered && <Coverage place={place} country={country} continent={continent} lat={lat} onCoverage={onCoverage} />}
      <p className="muted small">{t('news.disclaimer')} {t('news.hazNote')} {t('news.localNote')}</p>
    </>
  )
}
