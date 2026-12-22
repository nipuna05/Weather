import { useEffect, useRef, useState } from 'react'
import { t, useLang } from '../i18n'
import { detectPlatform, findApk, isIosSafari, isNativeApp, isStandalone, promptInstall, useInstallState } from '../lib/install'

const PLATFORMS = [
  { id: 'android', icon: '🤖', name: 'Android' },
  { id: 'ios', icon: '🍎', name: 'iPhone / iPad (iOS)' },
  { id: 'windows', icon: '🪟', name: 'Windows' },
]

export default function InstallApp() {
  useLang()
  const me = detectPlatform(), st = useInstallState()
  const [open, setOpen] = useState(false), [msg, setMsg] = useState(''), [apk, setApk] = useState(null), [copied, setCopied] = useState(false)
  const [nudge, setNudge] = useState(() => !localStorage.getItem('installNudge') && ['android', 'ios'].includes(detectPlatform()))
  const closeRef = useRef(null)
  const done = st.installed || isStandalone() || isNativeApp()

  useEffect(() => { if (open) { closeRef.current?.focus(); findApk().then(setApk); const k = (e) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) } }, [open])
  if (done) return null

  const dismissNudge = () => { localStorage.setItem('installNudge', '1'); setNudge(false) }
  const install = async () => { const r = await promptInstall(); setMsg(r === 'accepted' ? t('inst.accepted') : r === 'dismissed' ? t('inst.cancelled') : t('inst.unavailable')) }
  const copy = async () => { try { await navigator.clipboard.writeText(location.href.split('#')[0]); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* ignore */ } }

  const Steps = ({ id }) => {
    if (id === 'ios') return (
      <ol className="steps">
        <li>{isIosSafari() ? t('inst.ios1ok') : t('inst.ios1')}</li><li>{t('inst.ios2')}</li><li>{t('inst.ios3')}</li>
        <li className="muted small">{t('inst.iosNote')}</li>
      </ol>
    )
    return (
      <>
        {st.can ? <button className="btn-link big" onClick={install}>📲 {t('inst.now')}</button>
          : <ol className="steps"><li>{id === 'android' ? t('inst.and1') : t('inst.win1')}</li></ol>}
        {id === 'android' && apk && <a className="chip" href={apk.url}>⬇️ {t('inst.apk')} {apk.version}</a>}
        {id === 'android' && apk && <p className="muted small">{t('inst.apkNote')}</p>}
        {msg && <p className="small">{msg}</p>}
      </>
    )
  }

  return (
    <>
      <button className="chip install-btn" onClick={() => setOpen(true)}>{t('inst.btn')}</button>
      {nudge && !open && (
        <div className="nudge" role="region" aria-label={t('inst.title')}>
          <span>📲 {t('inst.nudge')}</span>
          <button className="chip on" onClick={() => { setOpen(true); dismissNudge() }}>{t('inst.btn')}</button>
          <button className="chip" onClick={dismissNudge} aria-label={t('news.dismiss')}>✕</button>
        </div>
      )}
      {open && (
        <div className="modal-bg" onClick={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="inst-title" onClick={(e) => e.stopPropagation()}>
            <header><h2 id="inst-title">{t('inst.title')}</h2><button ref={closeRef} className="chip" onClick={() => setOpen(false)} aria-label={t('inst.close')}>✕</button></header>
            <p className="muted">{t('inst.sub')}</p>
            <div className="plat-grid">
              {PLATFORMS.map((p) => {
                const mine = p.id === me
                return (
                  <section key={p.id} className={'plat ' + (mine ? 'mine' : 'off')} aria-disabled={!mine}>
                    <h3>{p.icon} {p.name} {mine && <span className="pill good">{t('inst.forYou')}</span>}</h3>
                    {mine ? <Steps id={p.id} /> : (
                      <>
                        <p className="muted small">{t('inst.other')}</p>
                        <button className="chip" onClick={copy}>{copied ? '✓ ' + t('inst.copied') : '🔗 ' + t('inst.copy')}</button>
                      </>
                    )}
                  </section>
                )
              })}
            </div>
            {(me === 'mac' || me === 'other') && (
              <div className="plat mine">
                <h3>🖥️ {t('inst.desktop')}</h3>
                {st.can ? <button className="btn-link" onClick={install}>📲 {t('inst.now')}</button> : <p className="muted small">{t('inst.win1')}</p>}
                {msg && <p className="small">{msg}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
