import { IS_APP } from './updates'
import { METEOALARM_URL } from './warnings'
import { t } from '../i18n'
import { riversNear, inSriLanka } from './rivers'
import { districtOf } from '../data/lkdistricts'
import { fetchRelief, NBRO_URL } from './landslide'

const LABEL = 'com.skypulse.weather'
let plugin
const runner = async () => (plugin ??= (await import('@capacitor/background-runner')).BackgroundRunner)

export const supported = () => IS_APP || (typeof Notification !== 'undefined')
export async function permission() {
  if (IS_APP) { try { const p = await (await runner()).checkPermissions(); return p.notifications === 'granted' ? 'granted' : p.notifications === 'denied' ? 'denied' : 'default' } catch { return 'default' } }
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}
export async function enable() {
  if (IS_APP) { try { const p = await (await runner()).requestPermissions({ apis: ['notifications'] }); return p.notifications === 'granted' ? 'granted' : 'denied' } catch { return 'denied' } }
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.requestPermission()
}

// Web: shown by the page itself, so only while it is open.
export async function show(title, body, tag) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg?.showNotification) return reg.showNotification(title, { body, tag, icon: './icon-192.png', badge: './icon-192.png' })
    new Notification(title, { body, tag, icon: './icon-192.png' })
  } catch { /* the browser refused */ }
}

// Native: hand the saved places, settings and the message wording to the background runner (it has no access to the app's storage or language).
export async function syncRunner(places, settings) {
  if (!IS_APP) return
  const strings = { rainTitle: t('ntf.rainTitle'), rainBody: t('ntf.rainBody'), light: t('nc.light'), moderate: t('nc.moderate'), heavy: t('nc.heavy'), warnTitle: t('ntf.warnTitle'), riverTitle: t('ntf.riverTitle'), riverBody: t('ntf.riverBody'), slideTitle: t('ls.ntfTitle'), slideBody: t('ls.ntfBody'), slideModelBody: t('ls.ntfModelBody'), lvlYellow: t('ls.yellow'), lvlAmber: t('ls.amber'), lvlRed: t('ls.red'), testTitle: t('ntf.testTitle'), testBody: t('ntf.testBody'), fogTitle: t('ntf.fogTitle'), fogBody: t('ntf.fogBody'), quakeTitle: t('ntf.quakeTitle'), quakeBody: t('ntf.quakeBody'), quakeBodyT: t('ntf.quakeBodyT'), volcTitle: t('ntf.volcTitle'), volcBody: t('ntf.volcBody'), tcTitle: t('ntf.tcTitle'), tcBody: t('ntf.tcBody') }
  const full = await Promise.all(places.map(async (p) => ({ id: p.id, city: p.city, lat: p.lat, lon: p.lon, district: inSriLanka(p.lat, p.lon) ? districtOf(p)?.name ?? null : null, relief: await fetchRelief(p.lat, p.lon) })))
  try { await (await runner()).dispatchEvent({ label: LABEL, event: 'syncPlaces', details: { places: full, settings: { on: settings.on, rain: settings.rain, warn: settings.warn, river: settings.river, slide: settings.slide }, rivers: nearbyRivers(places), proxy: METEOALARM_URL, nbro: NBRO_URL, strings } }) } catch { /* runner not ready */ }
}
// Rivers within 60 km of any saved place (Sri Lanka only), with the flood thresholds the background job compares against.
export const nearbyRivers = (places) => [...new Map(places.flatMap((p) => riversNear(p.lat, p.lon, 60)).map((r) => [r.id, { id: r.id, river: r.river, place: r.place, lat: r.lat, lon: r.lon, t5: r.t5, t20: r.t20 }])).values()]

export async function runnerCheck(event = 'checkAlerts') {
  if (!IS_APP) return
  try { await (await runner()).dispatchEvent({ label: LABEL, event, details: {} }) } catch { /* ignore */ }
}
