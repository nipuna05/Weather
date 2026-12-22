// Bangladesh: Bangladesh Meteorological Department (BMD) CAP alerts, https://cap.bmd.gov.bd (RSS list + one CAP XML per alert).
// BMD has no dedicated landslide warning type. Its landslide advice sits inside heavy-rainfall warnings for the Chattogram hill districts
// ("landslides may also occur ... residents in hilly areas should remain alert"). So this feed keeps ONLY alerts whose own text mentions a
// landslide, shows BMD's wording, and says in `source` that it is a rain warning. An empty result is weak evidence of safety: see CAVEATS.
// Format checked against the alerts in BMD's feed (Sep-Dec 2026); no CAP with a "Landslide" event code has been seen there.

export const LANDSLIDE_RE = /landslide|land slide|mudslide|mud slide|landslip|slope failure|hill ?slide/i
const tag = (s, n) => { const m = s.match(new RegExp(`<(?:cap:)?${n}>([\\s\\S]*?)</(?:cap:)?${n}>`)); return m ? unxml(m[1]) : '' }
const unxml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim()

export function parseBmdRss(xml) { // -> [{ id, url }] newest first as listed
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => ({ id: tag(m[1], 'guid'), url: tag(m[1], 'link'), title: tag(m[1], 'title') })).filter((i) => /^https:\/\/cap\.bmd\.gov\.bd\//.test(i.url))
}

export function parseBmdCap(xml) {
  if (!/<(?:cap:)?alert[\s>]/.test(xml)) return null
  const info = (xml.match(/<(?:cap:)?info>([\s\S]*?)<\/(?:cap:)?info>/) || [])[1] || ''
  const areas = [...info.matchAll(/<(?:cap:)?area>([\s\S]*?)<\/(?:cap:)?area>/g)].map((m) => ({
    name: tag(m[1], 'areaDesc'),
    polygons: [...m[1].matchAll(/<(?:cap:)?polygon>([\s\S]*?)<\/(?:cap:)?polygon>/g)].map((p) => p[1].trim().split(/\s+/).map((c) => c.split(',').map(Number)).filter((c) => c.length === 2 && c.every(Number.isFinite))).filter((r) => r.length >= 3),
  }))
  return {
    id: tag(xml, 'identifier'), status: tag(xml, 'status'), msgType: tag(xml, 'msgType'), sent: tag(xml, 'sent'),
    event: tag(info, 'event'), severity: tag(info, 'severity'), headline: tag(info, 'headline'), description: tag(info, 'description'), instruction: tag(info, 'instruction'),
    effective: tag(info, 'effective') || tag(xml, 'sent'), expires: tag(info, 'expires'), web: tag(info, 'web'), areas,
  }
}

const inRing = (lat, lon, r) => { // CAP polygons are "lat,lon lat,lon ..."
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [yi, xi] = r[i], [yj, xj] = r[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const norm = (s) => String(s || '').toLowerCase().replace(/chattogram/g, 'chittagong').replace(/barishal/g, 'barisal').replace(/\b(division|district|hill|city|sadar|upazila|metropolitan)\b/g, '').replace(/[^a-z]/g, '')
const sentence = (t) => (String(t).split(/(?<=[.!?])\s+/).find((s) => LANDSLIDE_RE.test(s)) || '').trim()

// place = { names: [district-level names] } from Nominatim. A place matches an area by polygon OR by district name: BMD's polygons are rough (the Cox's Bazar one is a self-crossing shape that leaves Cox's Bazar town outside it), while its areaDesc names the district.
export function bmdAlerts(caps, lat, lon, now, place = {}) {
  const names = (place.names || []).map(norm).filter(Boolean)
  const out = []
  for (const c of caps) {
    if (!c || c.status !== 'Actual' || c.msgType === 'Cancel') continue
    const body = `${c.event} ${c.headline} ${c.description} ${c.instruction}`
    if (!LANDSLIDE_RE.test(body)) continue
    const from = Date.parse(c.effective), until = Date.parse(c.expires)
    if (Number.isFinite(from) && from > now + 36 * 3600e3) continue
    if (Number.isFinite(until) ? until < now : !(Number.isFinite(from) && from > now - 3 * 86400e3)) continue
    const hit = c.areas.find((a) => a.polygons.some((r) => inRing(lat, lon, r)) || (norm(a.name) !== '' && names.includes(norm(a.name))))
    if (!hit) continue
    const level = c.severity === 'Extreme' ? 'red' : c.severity === 'Severe' ? 'orange' : 'yellow'
    out.push({
      id: 'bmd-' + c.id, source: 'BMD (Bangladesh Meteorological Department), rain warning that mentions landslides', level, severity: level === 'red' ? 'extreme' : level === 'orange' ? 'warning' : 'watch',
      title: c.headline || c.event, text: (sentence(c.instruction) || sentence(c.description) || c.headline).slice(0, 700), area: c.areas.map((a) => a.name).filter(Boolean).join(', '),
      from: Number.isFinite(from) ? new Date(from).toISOString() : null, until: Number.isFinite(until) ? new Date(until).toISOString() : null, language: 'en', url: c.web || 'https://cap.bmd.gov.bd/',
    })
  }
  return out
}
