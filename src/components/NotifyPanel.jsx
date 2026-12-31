import { useEffect, useState } from 'react'
import { t, useLang } from '../i18n'
import { IS_APP } from '../lib/updates'
import { setSettings, useSaved } from '../lib/saved'
import { enable, permission, runnerCheck, show, syncRunner } from '../lib/notify'

// The alert switches for the saved places. Android app: a full card in the Settings tab (plain). Website: folded inside the Saved places card.
// The background checks themselves run in SavedPlaces (always mounted); this is only the controls.
export default function NotifyPanel({ plain }) {
  useLang()
  const { places, settings } = useSaved()
  const [perm, setPerm] = useState('default'), [msg, setMsg] = useState('')
  useEffect(() => { permission().then(setPerm) }, [settings.on])

  const turnOn = async () => { const p = await enable(); setPerm(p); if (p === 'granted') setSettings({ on: true }) }
  const test = async () => {
    if (IS_APP) { await syncRunner(places, settings); await runnerCheck('testNotification') } else await show(t('ntf.testTitle'), t('ntf.testBody'), 'test')
    setMsg(t('sv.testSent'))
  }
  const on = settings.on && perm === 'granted'
  const title = `🔔 ${t('ntf.title')} ${on ? '· ' + t('ntf.on') : ''}`
  const body = (
    <>
      <label className="sw"><input type="checkbox" checked={settings.rain} onChange={(e) => setSettings({ rain: e.target.checked })} /> {t('ntf.rain')}</label>
      <label className="sw"><input type="checkbox" checked={settings.river} onChange={(e) => setSettings({ river: e.target.checked })} /> {t('ntf.river')}</label>
      <label className="sw"><input type="checkbox" checked={settings.slide} onChange={(e) => setSettings({ slide: e.target.checked })} /> {t('ntf.slide')}</label>
      <label className="sw"><input type="checkbox" checked={settings.warn} onChange={(e) => setSettings({ warn: e.target.checked })} /> {t('ntf.warn')}</label>
      {perm === 'denied' && <p className="muted small">{t('ntf.denied')}</p>}
      <div className="saved-row">
        {!on ? <button className="chip on" onClick={turnOn}>{t('ntf.enable')}</button>
          : <><button className="chip" onClick={() => setSettings({ on: false })}>{t('ntf.off')}</button><button className="chip" onClick={test}>{t('ntf.test')}</button></>}
      </div>
      {msg && <small className="muted">{msg}</small>}
      <p className="muted small">{IS_APP ? t('ntf.appNote') : t('ntf.webNote')}</p>
    </>
  )
  return plain
    ? <section className="card notify"><h2>{title}</h2>{body}</section>
    : <details className="saved-alerts"><summary>{title}</summary>{body}</details>
}
