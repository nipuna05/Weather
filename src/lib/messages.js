import { ago, districtName, fmtDate, fmtTime, kindName, t } from '../i18n'
import { fmtRain, fmtWind } from './units'
import { districtOf } from '../data/lkdistricts'
import { NBRO_SEVERITY, OFFICIAL_SEVERITY, caine, nbroActive, nbroDistrict } from './landslide'
const SEV_RIVER = { high: 'watch', flood: 'warning', severe: 'extreme' }
import { km } from './api'
import { describeOrigin, whereIs } from './places'
import { verifyFog } from './nearbyCore'

export const RANK = { extreme: 3, warning: 2, watch: 1, info: 0 }
const KIND_ORDER = { official: 0, forecast: 1, hazard: 2, quake: 3 }
const quakeSev = (m) => (m >= 7 ? 'extreme' : m >= 6 ? 'warning' : m >= 5 ? 'watch' : 'info')

// One list for the banner and the News tab. center/radiusKm describe the viewed place or area.
const NEAR_ICON = { fog: '🌫️', rain: '🌧️', gust: '💨' }
export function buildMessages({ official, haz, quakes, derived, rivers, landslide, around, stations, loc, center, radiusKm = 0 }) {
  const out = []
  for (const a of official?.alerts ?? []) out.push({ near: a.near, d: a.d, id: 'o' + a.id, kind: 'official', severity: a.severity, title: a.title, text: a.text, source: a.source, area: a.area, where: a.area, until: a.until, when: a.from ? Date.parse(a.from) : null, url: a.url, weak: !!a.broad })
  for (const a of derived ?? []) {
    const agree = a.total > 1 ? t('al.agree', { a: a.agree, n: a.total }) + (a.agree < a.total ? t('al.partial') : t('al.all')) + '. ' : ''
    out.push({ id: 'f' + a.id, kind: 'forecast', severity: a.severity, title: `${a.icon} ${a.title}`, text: a.detail, extra: agree + a.tip, source: t('news.calc'), when: Date.parse(a.day + 'T12:00'), unconfirmed: a.total > 1 && a.agree * 2 < a.total, weak: a.total > 1 && a.agree * 2 < a.total })
  }
  // Hazards the forecast shows for cities around the place. Each one is verified first: 2+ weather models must agree, and fog is checked against airport reports.
  for (const a of around ?? []) {
    const w = { weekday: 'short', hour: 'numeric', minute: '2-digit' }
    const obs = a.hazard === 'fog' ? verifyFog(a, stations) : { status: 'none' }
    const km1 = (m) => Math.round((m ?? 0) / 100) / 10
    const modelLine = a.confirmed ? t('near.v.models', { a: a.agree, n: a.of }) : a.of >= 2 ? t('near.v.few', { a: a.agree, n: a.of }) : t('near.v.one')
    const obsLine = obs.status === 'seen' ? t('near.v.seen', { name: obs.st.name, v: Math.round((obs.st.visM ?? 0) / 10) * 10, min: obs.age })
      : obs.status === 'contra' || obs.status === 'contradicted' ? t('near.v.contra', { name: obs.st.name, km: km1(obs.st.visM) })
      : obs.context ? t('near.v.context', { name: obs.context.st.name, km: km1(obs.context.st.visM) }) : ''
    // truth rule: fog seen at an airport is true whatever the models say; fog contradicted by an airport right now is not; otherwise the models decide
    const ok = obs.status === 'seen' ? true : obs.status === 'contradicted' ? false : !!a.confirmed
    // an airport report is the best evidence of how bad it is: severity from the observed visibility (under 200 m extreme, under 500 m warning)
    const sev = obs.status === 'seen' ? (obs.st.visM != null && obs.st.visM < 200 ? 'extreme' : obs.st.visM != null && obs.st.visM < 500 ? 'warning' : 'watch') : a.severity
    const shown = a.places.slice(0, 3).map((p) => t('near.place', { name: districtName(p.name), d: p.d })).join(', ') + (a.places.length > 3 ? t('near.more', { n: a.places.length - 3 }) : '')
    const head = t('near.title', { lvl: t('near.lvl.' + a.hazard + '.' + sev), places: shown })
    const first = obs.status === 'seen' || obs.status === 'contradicted' ? obsLine : modelLine
    out.push({
      id: 'n' + a.id.replace(/-u$/, '') + (ok ? '' : 'u'), kind: 'forecast', near: true, hazardNear: true, unconfirmed: !ok, severity: ok ? sev : 'watch',
      title: `${NEAR_ICON[a.hazard]} ${ok ? '' : t('near.unconfirmed') + ' '}${head}`,
      text: [first, t('near.text.' + a.hazard, { v: a.hazard === 'gust' ? fmtWind(a.val) : a.hazard === 'rain' ? fmtRain(a.val, 0) : a.val, from: fmtTime(a.from, w), to: fmtTime(a.to, w) }), t('near.est')].join(' '),
      extra: [obs.status === 'seen' ? '' : first === obsLine ? modelLine : obsLine, t('near.tip.' + a.hazard)].filter(Boolean).join(' '), // seen at an airport: that settles it, the model count is not repeated
      source: t('near.source'), where: a.places.map((p) => districtName(p.name)).join(', '), d: a.d, when: a.from,
    })
  }
  const ls = landslide
  if (ls?.nbro && nbroActive(ls.nbro.latest)) {
    const rep = ls.nbro.latest
    const targets = loc ? [districtOf(loc)?.name].filter(Boolean) : (ls.areaDistricts ?? rep.districts.map((d) => d.district))
    for (const name of targets) {
      const d = nbroDistrict(rep, name)
      if (!d) continue
      out.push({ id: 'nbro' + name + d.level + rep.messageId, kind: 'official', severity: NBRO_SEVERITY[d.level], title: '⛰️ ' + t('ls.msgOfficial', { d: districtName(name), lvl: t('ls.' + d.level) }), text: d.levels[d.level].map((x) => x.name).join(', '), source: 'NBRO · Disaster Management Centre (Sri Lanka)', area: name, where: name, until: rep.validTo, when: Date.parse(rep.issued), url: rep.url })
    }
  }
  for (const a of ls?.official?.alerts ?? []) out.push({ id: 'lso' + a.id, kind: 'official', severity: OFFICIAL_SEVERITY[a.level] || 'watch', title: '⛰️ ' + a.title, text: a.text, source: a.source, area: a.area, where: a.area, until: a.until, when: a.from ? Date.parse(a.from) : null, url: a.url })
  if (ls?.model && (ls.model.level === 'elevated' || ls.model.level === 'high')) {
    const m = ls.model
    out.push({ id: 'lsm' + m.level, kind: 'forecast', severity: m.level === 'high' ? 'warning' : 'watch', title: '⛰️ ' + t('ls.msgModel', { lvl: t('ls.m.' + m.level) }), text: t('ls.msgModelText', { mm: fmtRain(m.mm, 0), D: m.D, th: fmtRain(caine(m.D), 0), when: fmtTime(m.peakT, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }), extra: t('ls.modelNote'), source: t('news.calc'), when: m.peakT })
  }
  for (const r of rivers ?? []) {
    if (!r.ok || !SEV_RIVER[r.level]) continue
    out.push({ id: 'r' + r.id, kind: 'forecast', severity: SEV_RIVER[r.level], title: `🌊 ${t('rv.' + r.level)}: ${r.river} (${r.place})`, text: t('rv.msg', { peak: Math.round(r.peak), date: fmtDate(r.peakDate, { weekday: 'short', day: 'numeric', month: 'short' }), ref: Math.round(r.level === 'severe' ? r.t20 : r.level === 'flood' ? r.t5 : r.t2) }), extra: t('rv.note'), source: t('rv.source'), when: Date.parse(r.peakDate + 'T12:00'), d: r.d })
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
  return dedupe(out).sort((a, b) => RANK[b.severity] - RANK[a.severity] || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.d ?? 0) - (b.d ?? 0))
}

// The same event often arrives from several sources (GDACS + USGS earthquake, GDACS + NASA storm, repeated official bulletins).
// Keep one entry per event: the most severe, then the first listed.
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const isQuake = (m) => m.kind === 'quake' || (m.kind === 'hazard' && /earthquake/i.test(m.title))
const isStorm = (m) => m.kind === 'hazard' && /cyclone|storm|typhoon|hurricane/i.test(m.title)
function dedupe(list) {
  const sorted = [...list].sort((a, b) => RANK[b.severity] - RANK[a.severity] || (a.kind === 'hazard' ? 0 : 1) - (b.kind === 'hazard' ? 0 : 1))
  const kept = []
  for (const m of sorted) {
    const dup = kept.some((k) => {
      if (k.id === m.id) return true
      if (k.kind === 'official' && m.kind === 'official') return norm(k.title) === norm(m.title) && norm(k.area) === norm(m.area) // same warning repeated for the same area
      if (k.kind === 'forecast' && m.kind === 'forecast') return norm(k.title) === norm(m.title) && k.when === m.when
      if (m.d == null || k.d == null) return false
      if (isQuake(k) && isQuake(m)) return Math.abs((k.when ?? 0) - (m.when ?? 0)) < 6 * 3600e3 && Math.abs(k.d - m.d) < 300
      if (isStorm(k) && isStorm(m)) return Math.abs(k.d - m.d) < 400
      return false
    })
    if (!dup) kept.push(m)
  }
  return kept
}

// Important = what should be pinned on top of every tab
export const important = (msgs) => msgs.filter((m) => RANK[m.severity] >= 2 && !m.weak && !m.unconfirmed && (m.kind !== 'quake' || (m.d ?? 0) < 1000) && (!m.near || (m.d ?? Infinity) <= 80)) // around-the-place items reach the banner only when within 80 km
export const whenText = (m) => (m.when ? ago(m.when) : '')

// ---- worldwide urgent items (independent of the viewed place) ----
export function buildUrgent(events, quakes, x = {}) {
  const { center = null, storms = [], space = [], local = [], volcanoes = [], haze = null, label = '', now = Date.now() } = x
  const out = []
  for (const e of events ?? []) {
    if (e.src === 'GDACS' && (e.level === 'Red' || e.level === 'Orange')) out.push({ id: e.id, sev: e.level === 'Red' ? 3 : 2, icon: ICON[e.type] ?? '⚠️', title: `${kindName(e.type)}: ${e.title}`, text: e.text, where: whereIs(e.lat, e.lon, e.country), lat: e.lat, lon: e.lon, url: e.url, time: e.time, src: 'GDACS', type: e.type })
    else if (e.src === 'NASA EONET' && e.type === 'TC' && e.track) out.push({ id: e.id, sev: 2, icon: '🌀', title: e.title, text: e.text, where: whereIs(e.lat, e.lon), lat: e.lat, lon: e.lon, url: e.url, time: e.time, src: 'NASA EONET', type: 'TC' })
  }
  // one entry per storm: GDACS and EONET can both list the same cyclone
  const dedup = []
  for (const u of out.sort((a, b) => b.sev - a.sev)) if (!(u.type === 'TC' && dedup.some((v) => v.type === 'TC' && km(u.lat, u.lon, v.lat, v.lon) < 400))) dedup.push(u)
  for (const q of quakes ?? []) if ((q.mag >= 6.5 || q.tsunami) && !dedup.some((v) => v.type === 'EQ' && km(q.lat, q.lon, v.lat, v.lon) < 300 && Math.abs(q.time - v.time) < 6 * 3600e3)) dedup.push({ id: 'q' + q.id, sev: q.mag >= 7.5 || q.tsunami ? 3 : 2, icon: q.tsunami ? '🌊' : '🌋', title: t('news.quake', { m: q.mag.toFixed(1) }) + (q.tsunami ? ' · tsunami flag' : ''), text: q.place, where: q.place.includes(', ') ? q.place.split(', ').pop() : whereIs(q.lat, q.lon), lat: q.lat, lon: q.lon, url: q.url, time: q.time, src: 'USGS', type: 'EQ' })
  // volcanoes: NASA EONET lists volcanoes with current activity (GDACS orange/red ones are already above). Nobody can say when one will erupt: only reported activity is shown.
  // official alert levels (USGS, GeoNet, weekly digest) come first; EONET's activity entry is dropped when an official one covers the same volcano (within 50 km)
  for (const v of volcanoes) dedup.push({ id: 'vo:' + v.id, sev: v.sev, icon: '🌋', title: t('gu.volcano.lvl', { name: v.name, lvl: v.level }), text: [v.text, v.weekly ? t('gu.volcano.weekly') : t('gu.volcano.official')].filter(Boolean).join(' '), where: v.country, lat: v.lat, lon: v.lon, url: v.url, time: v.time, src: v.src, type: 'VO' })
  for (const e of events ?? []) if (e.src === 'NASA EONET' && e.type === 'VO' && now - e.time < 10 * 864e5 && !volcanoes.some((v) => km(v.lat, v.lon, e.lat, e.lon) < 50) && !dedup.some((v) => v.type === 'VO' && km(v.lat, v.lon, e.lat, e.lon) < 50)) dedup.push({ id: e.id, sev: 2, icon: '🌋', title: `${kindName('VO')}: ${e.title}`, text: t('gu.volcano'), where: whereIs(e.lat, e.lon), lat: e.lat, lon: e.lon, url: e.url, time: e.time, src: 'NASA EONET', type: 'VO' })
  // earthquakes that matter where you are: M5.0+ within 300 km of the viewed place, even when they are not world-news size
  if (center) for (const q of quakes ?? []) if (q.mag >= 5 && !(q.mag >= 6.5 || q.tsunami) && km(center.lat, center.lon, q.lat, q.lon) <= 300) dedup.push({ id: 'q' + q.id, sev: q.mag >= 6 ? 3 : 2, icon: '🌋', title: t('news.quake', { m: q.mag.toFixed(1) }), text: q.place, where: q.place.includes(', ') ? q.place.split(', ').pop() : whereIs(q.lat, q.lon), lat: q.lat, lon: q.lon, url: q.url, time: q.time, src: 'USGS', type: 'EQ' })
  // storms: one entry per warning type with the count, so a tornado outbreak is one line and not fifty
  const by = {}
  for (const a of storms) if (a.expires > now && a.sent <= now + 3600e3) (by[a.event] ??= []).push(a)
  for (const [event, list] of Object.entries(by)) {
    const g = list.find((a) => a.lat != null) ?? list[0], first = (g.area || '').split(';')[0].trim()
    dedup.push({ id: 'nws:' + event, sev: 3, icon: /Tornado/.test(event) ? '🌪️' : /Surge/.test(event) ? '🌊' : '🌀', title: list.length > 1 ? t('gu.storm.n', { event, n: list.length }) : event, text: t('gu.storm.text'), where: first ? first + ', USA' : 'USA', lat: g.lat, lon: g.lon, url: 'https://www.weather.gov/', time: Math.max(...list.map((a) => a.sent)), src: 'US National Weather Service', type: 'NWS' })
  }
  // rare space events (asteroid flybys under 5 lunar distances, comets under 0.3 au)
  for (const o of space) {
    const days = Math.max(0, Math.ceil((o.when - now) / 864e5)), when = new Date(o.when).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    dedup.push({ id: 'sp:' + o.id, sev: 1, icon: o.kind === 'comet' ? '☄️' : '🪨', title: t(o.kind === 'comet' ? 'gu.comet' : 'gu.asteroid', { name: o.name }), text: t(o.kind === 'comet' ? 'gu.comet.text' : 'gu.asteroid.text', { when, d: o.distLd < 1000 ? o.distLd.toLocaleString() : Math.round(o.distLd).toLocaleString(), km: o.distKm.toLocaleString(), size: o.sizeM ?? '?', au: o.distAu.toFixed(2) }), where: days === 0 ? t('gu.today') : t('gu.inDays', { n: days }), lat: null, lon: null, url: o.url, time: o.when, src: 'NASA/JPL', type: 'SP', future: true })
  }
  // hazy air expected at the viewed place (one-model estimate, so it is a heads-up and never a warning)
  if (haze) {
    const at = (ms) => new Date(ms).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
    dedup.push({ id: 'haze', sev: 1, icon: '🌫️', title: t('gu.haze', { pm: haze.peak }), where: haze.upHazy && haze.origin ? t('gu.haze.fromto', { from: describeOrigin(haze.origin, t('dir.' + haze.from), label, center), to: label }) : label, lat: null, lon: null, url: 'https://open-meteo.com/en/docs/air-quality-api', time: now, src: 'CAMS atmosphere model (Open-Meteo)', type: 'HAZE',
      text: t('gu.haze.text', { cur: haze.cur, pm: haze.peak, lvl: t('gu.haze.lvl.' + haze.level) }) + t('gu.haze.window', { within: haze.withinDays <= 1 ? t('gu.haze.in1') : t('gu.haze.inN', { n: haze.withinDays }), from: at(haze.startAt), to: at(haze.endAt), when: at(haze.peakAt) }) + (!haze.from ? t('gu.haze.calm') : haze.upHazy && haze.origin ? t('gu.haze.up', { dir: t('dir.' + haze.from), km: haze.origin.km, up: haze.origin.pm }) : t('gu.haze.local')) + (haze.visKm != null ? t('gu.haze.vis', { km: haze.visKm, when: at(haze.visAt) }) : '') + t('gu.haze.note') })
  }
  // fog and storm hazards the app has confirmed around the viewed place (already checked by several models / airport reports)
  for (const m of local) dedup.push({ id: 'l' + m.id, sev: m.severity === 'extreme' ? 3 : 2, icon: m.title.match(/^\S+/)?.[0] ?? '⚠️', title: m.title.replace(/^\S+\s*/, ''), text: m.text, where: m.where, lat: null, lon: null, d: m.d, url: null, time: m.when ?? now, src: m.source, type: 'LOCAL' })
  return dedup.sort((a, b) => b.sev - a.sev || (a.future ? 1 : 0) - (b.future ? 1 : 0) || b.time - a.time)
}
const ICON = { EQ: '🌋', TC: '🌀', FL: '🌊', VO: '🌋', DR: '🏜️', WF: '🔥', TS: '🌊' }
