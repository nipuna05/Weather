// Rare space events, from NASA/JPL's Close Approach Data (ssd-api.jpl.nasa.gov/cad.api). JPL sends no CORS header, so browsers go through the Worker.
// Only genuinely unusual passes are kept, so the list is empty most days:
//   asteroid: closer than 5 lunar distances and at least ~40 m across (H <= 25), or closer than 0.05 au and at least ~140 m (H <= 22)
//   comet:    closer than 0.3 au to Earth
// Nothing here is a hazard forecast: every object listed is a known, tracked flyby that does not hit Earth.
const LD = 0.00257 // 1 lunar distance in au
export const SPACE_QUERIES = [
  { kind: 'asteroid', days: 30, q: 'dist-max=0.0128&h-max=25' },
  { kind: 'asteroid', days: 30, q: 'dist-max=0.05&h-max=22' },
  { kind: 'comet', days: 90, q: 'kind=c&dist-max=0.3' },
]
export const spaceUrl = (x) => `https://ssd-api.jpl.nasa.gov/cad.api?${x.q}&date-min=now&date-max=%2B${x.days}&sort=date&fullname=true`

// Rough diameter from absolute magnitude H (albedo 0.14): D(km) = 1329 / sqrt(albedo) * 10^(-H/5)
export const diameterM = (h) => (h == null ? null : Math.round((1329 / Math.sqrt(0.14)) * Math.pow(10, -h / 5) * 1000))

export function parseCad(json, kind) {
  const f = json?.fields, rows = json?.data
  if (!f || !Array.isArray(rows)) return []
  const ix = (n) => f.indexOf(n), out = []
  for (const r of rows) {
    const dist = Number(r[ix('dist')]), h = r[ix('h')] == null ? null : Number(r[ix('h')])
    const cd = String(r[ix('cd')] ?? ''), when = Date.parse(cd.replace(/-/g, ' ') + ' UTC') // "2026-Dec-23 18:44" is UTC
    const des = String(r[ix('des')] ?? '').trim(), name = String(r[ix('fullname')] ?? '').replace(/^\s*\(?|\)?\s*$/g, '').trim() || des
    if (!des || !Number.isFinite(dist) || !Number.isFinite(when)) continue
    out.push({ id: `${kind}:${des}:${cd}`, kind, name, when, distAu: dist, distLd: Math.round((dist / LD) * 10) / 10, distKm: Math.round(dist * 149597870.7), h, sizeM: kind === 'asteroid' ? diameterM(h) : null, speedKms: Number(r[ix('v_rel')]) || null, url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(des)}` })
  }
  return out
}

// Merge the three queries, drop repeats of the same flyby and anything already past.
export function mergeSpace(parts, now = Date.now()) {
  const seen = new Set(), out = []
  for (const x of parts.flat()) if (x.when > now - 6 * 3600e3 && !seen.has(x.id)) { seen.add(x.id); out.push(x) }
  return out.sort((a, b) => a.when - b.when)
}
