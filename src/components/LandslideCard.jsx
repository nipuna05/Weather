import { districtName, t, useLang, fmtTime, fmtDateTime } from '../i18n'
import { districtOf } from '../data/lkdistricts'
import { nbroActive, caine } from '../lib/landslide'
import { fmtRain } from '../lib/units'

const COLOR = { low: '#22c55e', watch: '#eab308', elevated: '#f97316', high: '#ef4444', yellow: '#eab308', amber: '#f97316', red: '#ef4444' }

// Landslides: the rainfall outlook works anywhere in the world (a model); Sri Lanka also gets the official NBRO district warnings.
export default function LandslideCard({ loc, model, nbro, nbroErr, isSL, area, official, onCoverage }) {
  useLang()
  const mine = loc && isSL ? districtOf(loc) : null
  const active = nbroActive(nbro?.latest)
  const rep = nbro?.latest
  const districts = rep?.districts ?? []
  const ordered = [...districts].sort((a, b) => (b.district === mine?.name) - (a.district === mine?.name))
  const lvl = (d) => (d.levels.red.length ? 'red' : d.levels.amber.length ? 'amber' : 'yellow')
  const shown = area ? ordered.filter((d) => !area.districts || area.districts.includes(d.district)) : ordered
  return (
    <section className="card landslide">
      <h2>⛰️ {t('ls.title')}</h2>

      {isSL && (
        <div className="ls-official">
          <h3><img className="flag-inline" src="https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Sri%20Lanka.svg?width=48" alt="Sri Lanka" /> {t('ls.nbro')}</h3>
          {nbroErr && !nbro && <p className="muted">{t('ls.nbroErr')}</p>}
          {rep && (
            <>
              <p className="muted small">{t('ls.issued', { t: fmtDateTime(rep.issued) })} · {active ? t('ls.validTo', { t: fmtDateTime(rep.validTo) }) : t('ls.ended', { t: fmtDateTime(rep.validTo) })}</p>
              {!active && <p>✅ {t('ls.none')}</p>}
              {active && !shown.length && <p>✅ {mine ? t('ls.noneHere', { d: districtName(mine.name) }) : t('ls.none')}</p>}
              {active && mine && !districts.some((d) => d.district === mine.name) && shown.length > 0 && <p>✅ {t('ls.noneHere', { d: districtName(mine.name) })}</p>}
              {active && shown.map((d) => (
                <div key={d.district} className={'ls-d' + (d.district === mine?.name ? ' mine' : '')}>
                  <div className="ls-dh"><b>{districtName(d.district)}</b>{d.district === mine?.name && <small className="muted"> · {mine.exact ? t('ls.yourDistrict') : t('ls.nearestDistrict')}</small>}<span className="rv-badge" style={{ background: COLOR[lvl(d)] }}>{t('ls.' + lvl(d))}</span></div>
                  {['red', 'amber', 'yellow'].filter((l) => d.levels[l].length).map((l) => (
                    <div key={l} className="ls-line"><span className="ls-dot" style={{ background: COLOR[l] }} /><small><b>{t('ls.' + l)}:</b> {d.levels[l].map((x) => x.name + (x.fresh ? '*' : x.shift === '↑' || x.shift === '↑↑' ? ' ↑' : x.shift ? ' ↓' : '')).join(', ')}</small></div>
                  ))}
                </div>
              ))}
              {active && <p className="muted small">{t('ls.legend')}</p>}
              <div className="cov-links"><a className="btn-link" href={rep.url} target="_blank" rel="noreferrer">↗ {t('ls.report')}</a></div>
            </>
          )}
        </div>
      )}

      {official && official.covered.length > 0 && (
        <div className="ls-official">
          <h3>🏛️ {t('ls.national', { who: official.covered.join(', ') })}</h3>
          {official.alerts.length === 0 && !official.caveats?.length && <p>✅ {t('ls.nationalNone', { who: official.covered.join(', ') })}</p>}
          {official.alerts.length === 0 && (official.caveats || []).map((c) => <p key={c}>ℹ️ {t('ls.cav.' + c)}</p>)}
          {official.failed.length > 0 && <p className="muted small">{t('ls.nationalFailed', { who: official.failed.join(', ') })}</p>}
          {official.alerts.map((a) => (
            <div key={a.id} className="ls-d">
              <div className="ls-dh"><b>{a.title}</b><span className="rv-badge" style={{ background: COLOR[{ yellow: 'yellow', orange: 'amber', red: 'red' }[a.level]] }}>{t('ls.o.' + a.level)}</span></div>
              <small className="muted">{a.source}{a.area ? ' · ' + a.area : ''}{a.until ? ' · ' + t('news.until', { t: fmtDateTime(a.until) }) : ''}</small>
              <p className="small">{a.text}</p>
              {a.url && <a className="chip" href={a.url} target="_blank" rel="noreferrer">↗</a>}
            </div>
          ))}
        </div>
      )}
      {official && official.covered.length === 0 && !isSL && <p className="muted small">{t('ls.nationalNo')}</p>}
      {model && (
        <div className="ls-model">
          <h3>🌍 {t('ls.model')}</h3>
          <p><span className="rv-badge" style={{ background: COLOR[model.level] }}>{t('ls.m.' + model.level)}</span> {t('ls.terrain.' + model.terrain)}{model.relief != null ? ` (${Math.round(model.relief)} m)` : ''}</p>
          <p className="small">{t('ls.rain', { past: fmtRain(model.past72, 0), next: fmtRain(model.next24, 0) })}
            {model.ratio >= 0.6 && <> {t('ls.peak', { mm: fmtRain(model.mm, 0), D: model.D, th: fmtRain(caine(model.D), 0), when: fmtTime(model.peakT, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) })}</>}</p>
          <p className="muted small">{t('ls.modelNote')}</p>
        </div>
      )}
      {!model && !isSL && <p className="muted">{t('ls.loading')}</p>}
      {onCoverage && <button className="linkish" onClick={onCoverage}>🧭 {t('cvg.open')}</button>}
    </section>
  )
}
