import { useEffect, useState } from 'react'
import { cityName, t, useLang } from '../i18n'
import { IS_APP } from '../lib/updates'
import { MAX_SAVED, isSaved, removePlace, savePlace, useSaved } from '../lib/saved'
import { permission, runnerCheck, supported, syncRunner } from '../lib/notify'
import { checkSavedPlaces } from '../lib/checker'
import NotifyPanel from './NotifyPanel'

// Up to 5 saved places, each watched for "rain soon" and official warnings.
export default function SavedPlaces({ current, onPick }) {
  useLang()
  const { places, settings } = useSaved()
  const [perm, setPerm] = useState('default'), [msg, setMsg] = useState('')
  useEffect(() => { permission().then(setPerm) }, [settings.on]) // also re-read after alerts are switched on elsewhere (Settings tab)

  // Keep the Android background runner in step with the saved places, and check right away when the app opens.
  useEffect(() => { if (IS_APP) syncRunner(places, settings).then(() => settings.on && perm === 'granted' && runnerCheck()) }, [places, settings, perm, useLang()]) // eslint-disable-line
  // Web: only while the page is open.
  useEffect(() => {
    if (IS_APP || !settings.on || perm !== 'granted' || !places.length) return
    const run = () => checkSavedPlaces(places, settings)
    run(); const id = setInterval(run, 600000)
    return () => clearInterval(id)
  }, [places, settings, perm])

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
      {!IS_APP && places.length > 0 && supported() && <NotifyPanel />}
    </section>
  )
}
