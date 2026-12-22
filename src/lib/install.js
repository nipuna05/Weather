import { useSyncExternalStore } from 'react'

// Which kind of device is this? Used so that only the matching install option is offered.
export function detectPlatform() {
  const ua = navigator.userAgent || ''
  const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua) || iPadOS) return 'ios'
  if (/windows/i.test(ua)) return 'windows'
  if (/mac/i.test(ua)) return 'mac'
  return 'other'
}
export const isIosSafari = () => detectPlatform() === 'ios' && !/crios|fxios|edgios|opios/i.test(navigator.userAgent) // Chrome/Firefox/Edge on iOS identify themselves
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
export const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.() // running inside the Android/iOS app already

// The browser fires this once when the page is installable; keep it so the button can trigger the real prompt.
let deferred = null, installed = false
const subs = new Set(), emit = () => subs.forEach((f) => f())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit() })
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit() })
}
let snap = { can: false, installed: false }
const snapshot = () => { if (snap.can !== !!deferred || snap.installed !== installed) snap = { can: !!deferred, installed }; return snap }
export const useInstallState = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, snapshot)
export async function promptInstall() {
  if (!deferred) return 'unavailable'
  deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null; emit()
  return outcome // 'accepted' | 'dismissed'
}

// Latest APK from the project's GitHub Releases (only exists after a release has been published).
export async function findApk() {
  try {
    const r = await fetch('https://api.github.com/repos/nipuna05/Weather/releases/latest')
    if (!r.ok) return null
    const d = await r.json(); const a = (d.assets || []).find((x) => x.name.endsWith('.apk'))
    return a ? { url: a.browser_download_url, version: d.tag_name } : null
  } catch { return null }
}
