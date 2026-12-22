// Nepal: landslide alerts from the BIPAD Portal (https://bipadportal.gov.np), the Government of Nepal's disaster information portal.
// Open API (CORS allowed): /api/v1/alert/?hazard=17 lists "Landslide" alerts. Each alert has a start and expiry time and a GeoJSON polygon
// (MultiPolygon) and/or a point. The format below was taken from the two landslide alerts in the portal's archive (both from 2019).
// Almost all alerts on the portal are river-flood and heavy-rain alerts from DHM, so an empty result is weak evidence of safety:
// the app shows a caveat next to it (see CAVEATS in worker/index.js).

export const LANDSLIDE_HAZARD = 17 // BIPAD hazard id of "Landslide" (/api/v1/hazard/)
const POINT_RADIUS_KM = 10 // alerts with only a point (no polygon): the place counts as affected within this distance

const ring = (x, y, r) => { // ray casting; r = [[lon, lat], ...]
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const inPolygon = (x, y, rings) => ring(x, y, rings[0]) && !rings.slice(1).some((h) => ring(x, y, h)) // outer ring minus holes
export function inGeoJson(lat, lon, g) {
  if (!g || !Array.isArray(g.coordinates)) return false
  if (g.type === 'Polygon') return inPolygon(lon, lat, g.coordinates)
  if (g.type === 'MultiPolygon') return g.coordinates.some((p) => inPolygon(lon, lat, p))
  return false
}
const km = (a, b, c, d) => { const r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r, x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)) }

export function bipadAlerts(records, lat, lon, now) {
  const out = []
  for (const a of records) {
    if (a.hazard !== LANDSLIDE_HAZARD || a.public === false || a.verified === false) continue
    const from = Date.parse(a.startedOn), until = Date.parse(a.expireOn)
    if (Number.isFinite(from) && from > now + 36 * 3600e3) continue
    if (Number.isFinite(until) ? until < now : !(Number.isFinite(from) && from > now - 7 * 86400e3)) continue // no expiry given: only if it started within a week
    const inside = a.polygon ? inGeoJson(lat, lon, a.polygon) : a.point?.coordinates ? km(lat, lon, a.point.coordinates[1], a.point.coordinates[0]) <= POINT_RADIUS_KM : false
    if (!inside) continue
    out.push({
      id: 'bipad-' + a.id, source: 'BIPAD Portal (Government of Nepal)', level: 'orange', severity: 'warning', // the portal gives no severity level for these alerts
      title: String(a.title || 'Landslide alert'), text: String(a.description || a.title || '').slice(0, 700), area: String(a.title || ''),
      from: Number.isFinite(from) ? new Date(from).toISOString() : null, until: Number.isFinite(until) ? new Date(until).toISOString() : null, language: 'en', url: 'https://bipadportal.gov.np/',
    })
  }
  return out
}
