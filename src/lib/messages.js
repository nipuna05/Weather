import { ago, kindName, t } from '../i18n'
import { km } from './api'
import { whereIs } from './places'

export const RANK = { extreme: 3, warning: 2, watch: 1, info: 0 }
const KIND_ORDER = { official: 0, forecast: 1, hazard: 2, quake: 3 }
const quakeSev = (m) => (m >= 7 ? 'extreme' : m >= 6 ? 'warning' : m >= 5 ? 'watch' : 'info')

// One list for the banner and the News tab. center/radiusKm describe the viewed place or area.
export function buildMessages({ official, haz, quakes, derived, center, radiusKm = 0 }) {
  const out = []
  for (const a of official?.alerts ?? []) out.push({ id: 'o' + a.id, kind: 'official', severity: a.severity, title: a.title, text: a.text, source: a.source, area: a.area, where: a.area, until: a.until, url: a.url, weak: !!a.broad })
  for (const a of derived ?? []) {
    const agree = a.total > 1 ? t('al.agree', { a: a.agree, n: a.total }) + (a.agree < a.total ? t('al.partial') : t('al.all')) + '. ' : ''
    out.push({ id: 'f' + a.id, kind: 'forecast', severity: a.severity, title: `${a.icon} ${a.title}`, text: a.detail, extra: agree + a.tip, source: t('news.calc'), when: Date.parse(a.day + 'T12:00'), weak: a.total > 1 && a.agree * 2 < a.total })
  }
  for (const h of haz?.items ?? []) {
    const sev = h.level === 'Red' ? 'extreme' : h.level === 'Orange' ? 'warning' : 'info'
    out.push({ id: 'h' + h.id, kind: 'hazard', severity: sev, title: `${kindName(h.kind)}: ${h.title}`, text: h.text, source: h.source + (h.level ? ` · ${h.level}` : ''), url: h.url, d: h.d, where: h.where, when: Date.parse(h.time) || null })
  }
  if (center) for (const q of quakes ?? []) {
    const d = km(center.lat, center.lon, q.lat, q.lon)
    if (d > Math.max(1000, radiusKm + 500) && q.mag < 6.5) continue
    out.push({ id: 'q' + q.id, kind: 'quake', severity: quakeSev(q.mag), title: t('news.quake', { m: q.mag.toFixed(1) }), text: q.place, where: q.place.includes(', ') ? q.place.split(', ').pop() : whereIs(q.lat, q.lon), source: 'USGS', url: q.url, d, when: q.time })
  }
  return out.sort((a, b) => RANK[b.severity] - RANK[a.severity] || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.d ?? 0) - (b.d ?? 0))
}

// Important = what should be pinned on top of every tab
export const important = (msgs) => msgs.filter((m) => RANK[m.severity] >= 2 && !m.weak && (m.kind !== 'quake' || (m.d ?? 0) < 1000))
export const whenText = (m) => (m.when ? ago(m.when) : '')

// ---- worldwide urgent items (independent of the viewed place) ----
export function buildUrgent(events, quakes) {
  const out = []
  for (const e of events ?? []) {
    if (e.src === 'GDACS' && (e.level === 'Red' || e.level === 'Orange')) out.push({ id: e.id, sev: e.level === 'Red' ? 3 : 2, icon: ICON[e.type] ?? '⚠️', title: `${kindName(e.type)}: ${e.title}`, text: e.text, where: whereIs(e.lat, e.lon, e.country), lat: e.lat, lon: e.lon, url: e.url, time: e.time, src: 'GDACS', type: e.type })
    else if (e.src === 'NASA EONET' && e.type === 'TC' && e.track) out.push({ id: e.id, sev: 2, icon: '🌀', title: e.title, text: e.text, where: whereIs(e.lat, e.lon), lat: e.lat, lon: e.lon, url: e.url, time: e.time, src: 'NASA EONET', type: 'TC' })
  }
  // one entry per storm: GDACS and EONET can both list the same cyclone
  const dedup = []
  for (const u of out.sort((a, b) => b.sev - a.sev)) if (!(u.type === 'TC' && dedup.some((v) => v.type === 'TC' && km(u.lat, u.lon, v.lat, v.lon) < 400))) dedup.push(u)
  for (const q of quakes ?? []) if (q.mag >= 6.5 || q.tsunami) dedup.push({ id: 'q' + q.id, sev: q.mag >= 7.5 || q.tsunami ? 3 : 2, icon: q.tsunami ? '🌊' : '🌋', title: t('news.quake', { m: q.mag.toFixed(1) }) + (q.tsunami ? ' · tsunami flag' : ''), text: q.place, where: q.place.includes(', ') ? q.place.split(', ').pop() : whereIs(q.lat, q.lon), lat: q.lat, lon: q.lon, url: q.url, time: q.time, src: 'USGS', type: 'EQ' })
  return dedup.sort((a, b) => b.sev - a.sev || b.time - a.time)
}
const ICON = { EQ: '🌋', TC: '🌀', FL: '🌊', VO: '🌋', DR: '🏜️', WF: '🔥', TS: '🌊' }
