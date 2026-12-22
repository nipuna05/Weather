import { Capacitor } from '@capacitor/core'

export const IS_APP = Capacitor.isNativePlatform()
export const APP_VERSION = __APP_VERSION__
// The app is served from https://localhost inside Capacitor, so the update list is always read from the published site.
const URL_ = 'https://nipuna05.github.io/Weather/updates.json'
const KEY = 'updates.cache', SEEN = 'updates.seen'

const parts = (v) => String(v).split('.').map((n) => parseInt(n, 10) || 0)
export const isNewer = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) } return false }
export const cached = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
export async function fetchUpdates() {
  const r = await fetch(`${URL_}?t=${Date.now()}`, { cache: 'no-store' })
  if (!r.ok) throw new Error('updates ' + r.status)
  const d = await r.json()
  if (!Array.isArray(d.releases)) throw new Error('bad updates file')
  localStorage.setItem(KEY, JSON.stringify(d))
  return d
}
// "Unread" = a release newer than the last one the person opened the tab on.
export const seenVersion = () => localStorage.getItem(SEEN) || APP_VERSION
export const markSeen = (d) => d?.releases?.length && localStorage.setItem(SEEN, d.releases.reduce((m, r) => (isNewer(r.version, m) ? r.version : m), APP_VERSION))
export const hasUnread = (d) => !!d?.releases?.some((r) => isNewer(r.version, seenVersion()))
export const pickLang = (o, lang) => (o && typeof o === 'object' && !Array.isArray(o) ? o[lang] ?? o.en : o)
