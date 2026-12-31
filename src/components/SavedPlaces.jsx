import { useEffect, useState } from 'react'
import { cityName, t, useLang } from '../i18n'
import { IS_APP } from '../lib/updates'
import { MAX_SAVED, isSaved, removePlace, savePlace, setSettings, useSaved } from '../lib/saved'
import { enable, permission, runnerCheck, supported, syncRunner } from '../lib/notify'
import { checkSavedPlaces } from '../lib/checker'

// Up to 5 saved places, each watched for "rain soon" and official warnings.
export default function SavedPlaces({ current, onPick }) {
  useLang()
  const { places, settings } = useSaved()
  const [perm, setPerm] = useState('default'), [msg, setMsg] = useState('')
  useEffect(() => { permission().then(setPerm) }, [])

  // Keep the Android background runner in step with the saved places, and check right away when the app opens.
  useEffect(() => { if (IS_APP) syncRunner(places, settings).then(() => settings.on && perm === 'granted' && runnerCheck()) }, [places, settings, perm, useLang()]) // eslint-disable-line
  // Web: only while the page is open.
  useEffect(() => {
    if (IS_APP || !settings.on || perm !== 'granted' || !places.length) return
    const run = () => checkSavedPlaces(places, settings)
    run(); const id = setInterval(run, 600000)
    return () => clearInterval(id)
  }, [places, settings, perm])

  const turnOn = async () => { const p = await enable(); setPerm(p); if (p === 'granted') setSettings({ on: true }) }
  const test = async () => { if (IS_APP) { await syncRunner(places, settings); await runnerCheck('testNotification') } else { const { show } = await import('../lib/notify'); await show(t('ntf.testTitle'), t('ntf.testBody'), 'test') } setMsg(t('sv.testSent')) }
  const canSave = current && !isSaved(current)
  const save = () => { if (!savePlace(current)) setMsg(t('sv.full', { n: MAX_SAVED })) }

  return (
    <section className="card saved">
      <div className="saved-row">
        <b>⭐ {t('sv.title')}</b>
        {places.map((p) => (
          <span key={p.id} className="chip-x"><button className="chip" onClick={() => onPick(p)}>{cityName(p.city, p.country)}</button><button className="x" onClick={() => removePlace(p)} aria-label={t('sv.remove') + ' ' + cityName(p.city, p.country)}>✕</button></span>
        ))}
        {canSave && <button className="chip on" onClick={save}>＋ {t('sv.save', { city: cityName(current.city, current.country) })}</button>}
        {!places.length && !canSave && <small className="muted">{t('sv.empty', { n: MAX_SAVED })}</small>}
      </div>
      {msg && <small className="muted">{msg}</small>}
      {places.length > 0 && supported() && (
        <details className="saved-alerts">
          <summary>🔔 {t('ntf.title')} {settings.on && perm === 'granted' ? '· ' + t('ntf.on') : ''}</summary>
          <label className="sw"><input type="checkbox" checked={settings.rain} onChange={(e) => setSettings({ rain: e.target.checked })} /> {t('ntf.rain')}</label>
          <label className="sw"><input type="checkbox" checked={settings.river} onChange={(e) => setSettings({ river: e.target.checked })} /> {t('ntf.river')}</label>
          <label className="sw"><input type="checkbox" checked={settings.slide} onChange={(e) => setSettings({ slide: e.target.checked })} /> {t('ntf.slide')}</label>
          <label className="sw"><input type="checkbox" checked={settings.warn} onChange={(e) => setSettings({ warn: e.target.checked })} /> {t('ntf.warn')}</label>
          {perm === 'denied' && <p className="muted small">{t('ntf.denied')}</p>}
          <div className="saved-row">
            {!(settings.on && perm === 'granted') ? <button className="chip on" onClick={turnOn}>{t('ntf.enable')}</button>
              : <><button className="chip" onClick={() => setSettings({ on: false })}>{t('ntf.off')}</button><button className="chip" onClick={test}>{t('ntf.test')}</button></>}
          </div>
          <p className="muted small">{IS_APP ? t('ntf.appNote') : t('ntf.webNote')}</p>
        </details>
      )}
    </section>
  )
}
