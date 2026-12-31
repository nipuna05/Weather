import { useEffect, useRef, useState } from 'react'
import { t, useLang } from '../i18n'
import { makeCard, targets } from '../lib/share'
import { IS_APP } from '../lib/updates'

// Share dialog: native share sheet when the device has one, direct links for the big platforms, copy link, and an image card.
export default function ShareSheet({ open, onClose, title, text, url, card }) {
  useLang()
  const [copied, setCopied] = useState(''), [busy, setBusy] = useState(false)
  const closeRef = useRef(null)
  useEffect(() => { if (!open) return; closeRef.current?.focus(); const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null

  const copy = async (what, value) => { try { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1800) } catch { /* clipboard blocked */ } }
  const native = () => navigator.share({ title, text, url }).catch(() => {})
  const blob = async () => (card ? makeCard(card) : null)
  const saveImage = async () => {
    setBusy(true)
    try { const b = await blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'skypulse-weather.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) } finally { setBusy(false) }
  }
  const shareImage = async () => {
    setBusy(true)
    try { const b = await blob(); const f = new File([b], 'skypulse-weather.png', { type: 'image/png' }); await navigator.share({ files: [f], title, text: text + ' ' + url }) } catch { /* cancelled */ } finally { setBusy(false) }
  }
  const canFiles = typeof navigator.canShare === 'function' && (() => { try { return navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }) } catch { return false } })()

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="share-title" onClick={(e) => e.stopPropagation()}>
        <header><h2 id="share-title">{t('share.title')}</h2><button ref={closeRef} className="chip" onClick={onClose} aria-label={t('inst.close')}>✕</button></header>
        <blockquote className="share-preview">{text}<small className="muted"> {url}</small></blockquote>
        {navigator.share && <button className="btn-link big" onClick={native}>📤 {t('share.native')}</button>}
        <div className="share-grid">
          {targets(url, text, title).map((s) => <a key={s.id} className="share-item" href={s.href} target="_blank" rel="noopener noreferrer"><span>{s.icon}</span>{s.name}</a>)}
          <button className="share-item" onClick={() => copy('link', url)}><span>🔗</span>{copied === 'link' ? '✓ ' + t('inst.copied') : t('inst.copy')}</button>
          <button className="share-item" onClick={() => copy('text', text + ' ' + url)}><span>📋</span>{copied === 'text' ? '✓' : t('share.copyText')}</button>
        </div>
        {card && (
          <div className="plat mine">
            <h3>🖼️ {t('share.card')}</h3>
            <p className="muted small">{t('share.cardHint')}</p>
            <div className="row">
              <button className="chip on" disabled={busy} onClick={saveImage}>⬇️ {t('share.save')}</button>
              {canFiles && <button className="chip" disabled={busy} onClick={shareImage}>📤 {t('share.sendImage')}</button>}
            </div>
          </div>
        )}
        <p className="small"><a href={IS_APP ? 'https://nipuna05.github.io/Weather/builder.html' : './builder.html'} target="_blank" rel="noopener"> {/* inside the app the page must come from the public site, so the code it makes points there */}🧩 {t('wg.embed')}</a></p>
        <p className="muted small">{t('share.note')}</p>
      </div>
    </div>
  )
}
