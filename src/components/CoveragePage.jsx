import { useEffect, useRef, useState } from 'react'
import { t, useLang } from '../i18n'
import { ISSUES_URL, LANDSLIDE_MISSING, LANDSLIDE_OFFICIAL, VOLCANO_MISSING, VOLCANO_OFFICIAL, WEATHER_OFFICIAL } from '../lib/coverage'

const Badge = ({ kind }) => <span className={'cvg-badge ' + kind}>{kind === 'official' ? '🏛️ ' + t('cvg.official') : kind === 'global' ? '🌍 ' + t('cvg.global') : '📊 ' + t('cvg.estimated')}</span>

// Official vs estimated: what a government agency warns about, and what SkyPulse works out itself from forecast models.
export default function CoveragePage({ open, onClose, place, official, landslide, hasRivers }) {
  useLang()
  const [tab, setTab] = useState('landslide')
  const closeRef = useRef(null)
  useEffect(() => { if (!open) return; closeRef.current?.focus(); const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null

  const wFeeds = official?.feeds?.map((f) => f.agency) ?? []
  const lCovered = landslide?.official?.covered ?? []
  const lOfficial = lCovered.length > 0 || !!landslide?.isSL
  const lWho = [...(landslide?.isSL ? ['Sri Lanka'] : []), ...lCovered].filter((x, i, a) => a.indexOf(x) === i).join(', ')
  const rows = place ? [
    { k: 'weather', kind: wFeeds.length ? 'official' : 'estimated', text: wFeeds.length ? wFeeds.join(', ') : t('cvg.st.estWeather') },
    { k: 'landslide', kind: lOfficial ? 'official' : 'estimated', text: lOfficial ? lWho : t('cvg.st.estLs') },
    { k: 'river', kind: 'estimated', text: t('cvg.st.estRiver') },
    { k: 'global', kind: 'global', text: t('cvg.st.global') },
  ] : []

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal cvg" role="dialog" aria-modal="true" aria-labelledby="cvg-title" onClick={(e) => e.stopPropagation()}>
        <header><h2 id="cvg-title">🧭 {t('cvg.title')}</h2><button ref={closeRef} className="chip" onClick={onClose} aria-label={t('inst.close')}>✕</button></header>
        <p className="muted small">{t('cvg.intro')}</p>
        <div className="cvg-legend"><Badge kind="official" /><span>{t('cvg.def.official')}</span><Badge kind="estimated" /><span>{t('cvg.def.estimated')}</span></div>

        {place && (
          <section className="cvg-here">
            <h3>{t('cvg.forPlace', { place })}</h3>
            {rows.map((r) => <div key={r.k} className="cvg-row"><b>{t('cvg.row.' + r.k)}</b><Badge kind={r.kind} /><small className="muted">{r.text}</small></div>)}
            {official === undefined && <small className="muted">{t('cvg.checking')}</small>}
          </section>
        )}

        <nav className="cvg-tabs" role="tablist">
          {['landslide', 'weather', 'volcano'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t('cvg.tab.' + k)}</button>)}
        </nav>

        {tab === 'landslide' && (
          <>
            <h3>{t('cvg.connected')} ({LANDSLIDE_OFFICIAL.length})</h3>
            {LANDSLIDE_OFFICIAL.map((c) => (
              <article key={c.cc} className="cvg-c">
                <div className="cvg-ch"><b>{c.country}</b><a className="linkish" href={c.url} target="_blank" rel="noreferrer">↗</a></div>
                <small>{c.agency}</small>
                <small className="muted">{t('cvg.how.' + c.how)} · {t('cvg.fresh', { n: c.mins })}</small>
                {c.flag && <small className="cvg-flag">ℹ️ {t('cvg.flag.' + c.flag)}</small>}
              </article>
            ))}
            <h3>{t('cvg.estAll')}</h3>
            <p className="muted small">{t('cvg.estLsText')}</p>
            <h3>{t('cvg.missing')} ({LANDSLIDE_MISSING.length})</h3>
            <p className="muted small">{t('cvg.missingIntro')}</p>
            {LANDSLIDE_MISSING.map((c) => (
              <article key={c.country} className="cvg-c miss">
                <div className="cvg-ch"><b>{c.country}</b></div>
                <small className="muted">{t('cvg.why.' + c.why)}</small>
              </article>
            ))}
          </>
        )}

        {tab === 'weather' && (
          <>
            <h3>{t('cvg.connected')} ({WEATHER_OFFICIAL().length})</h3>
            {WEATHER_OFFICIAL().map((c) => <article key={c.country} className="cvg-c"><div className="cvg-ch"><b>{c.country}</b></div><small>{c.agency}</small></article>)}
            <p className="muted small">{t('cvg.capNote')}</p>
            <h3>{t('cvg.missing')}</h3>
            <p className="muted small">{t('cvg.wmissingText')}</p>
            <h3>{t('cvg.estAll')}</h3>
            <p className="muted small">{t('cvg.estWeatherText')}</p>
            {hasRivers !== false && <><h3>{t('cvg.row.river')}</h3><p className="muted small">{t('cvg.riverText')}</p></>}
          </>
        )}

        {tab === 'volcano' && (
          <>
            <p className="muted small">{t('cvg.vo.intro')}</p>
            <h3>{t('cvg.connected')} ({VOLCANO_OFFICIAL.length})</h3>
            {VOLCANO_OFFICIAL.map((c) => (
              <article key={c.id} className="cvg-c">
                <div className="cvg-ch"><b>{c.country}</b><a className="linkish" href={c.url} target="_blank" rel="noreferrer">↗</a></div>
                <small>{c.agency}</small>
                <small className="muted">{t('cvg.vo.' + c.how)}</small>
              </article>
            ))}
            <h3>{t('cvg.missing')} ({VOLCANO_MISSING.length})</h3>
            {VOLCANO_MISSING.map((c) => <article key={c.country} className="cvg-c miss"><div className="cvg-ch"><b>{c.country}</b></div><small className="muted">{t('cvg.vo.miss.' + c.why)}</small></article>)}
          </>
        )}

        <p className="cvg-help">{t('cvg.help')} <a className="linkish" href={ISSUES_URL} target="_blank" rel="noreferrer">{t('cvg.helpLink')}</a></p>
      </div>
    </div>
  )
}
