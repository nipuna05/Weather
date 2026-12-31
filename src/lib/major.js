// Which major events should wake a saved place's owner up? Pure (no imports), shared in spirit with public/runners/background.js (which cannot import).
// Each notice is { key, kind, placeId, city, ...numbers }: the caller formats the words, so this can be tested without a browser.
const rad = Math.PI / 180
export const kmApart = (a, b, c, d) => 12742 * Math.asin(Math.sqrt(Math.sin(((c - a) * rad) / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((d - b) * rad) / 2) ** 2))

export const MAJOR = { quakeMag: 5.5, quakeKm: 300, quakeNearMag: 5.0, quakeNearKm: 100, tsunamiKm: 500, quakeAgeH: 12, volcKm: 300, tcKm: 600 }

export function majorNotices(places, { quakes = [], volcanoes = [], events = [] } = {}, now = Date.now()) {
  const out = []
  for (const p of places) {
    for (const q of quakes) {
      if (now - q.time > MAJOR.quakeAgeH * 3600e3 || now < q.time - 600e3) continue
      const d = kmApart(p.lat, p.lon, q.lat, q.lon)
      if ((q.mag >= MAJOR.quakeMag && d <= MAJOR.quakeKm) || (q.mag >= MAJOR.quakeNearMag && d <= MAJOR.quakeNearKm) || (q.tsunami && d <= MAJOR.tsunamiKm)) out.push({ key: `quake:${p.id}:${q.id}`, kind: 'quake', placeId: p.id, city: p.city, lat: p.lat, lon: p.lon, mag: q.mag, where: q.place, d: Math.round(d), tsunami: !!q.tsunami })
    }
    // volcano: official Watch / Warning (or GeoNet level 3+) within 300 km. The id carries the level, so a rise in level notifies again.
    for (const v of volcanoes) {
      if (!v.official || v.sev < 2) continue
      const d = kmApart(p.lat, p.lon, v.lat, v.lon)
      if (d <= MAJOR.volcKm) out.push({ key: `volc:${p.id}:${v.id}`, kind: 'volcano', placeId: p.id, city: p.city, lat: p.lat, lon: p.lon, name: v.name, level: v.level, d: Math.round(d) })
    }
    for (const e of events) {
      if (e.src !== 'GDACS' || (e.level !== 'Red' && e.level !== 'Orange')) continue
      const d = kmApart(p.lat, p.lon, e.lat, e.lon)
      if (e.type === 'TC' && d <= MAJOR.tcKm) out.push({ key: `tc:${p.id}:${e.id}:${e.level}`, kind: 'cyclone', placeId: p.id, city: p.city, lat: p.lat, lon: p.lon, name: e.title, level: e.level, d: Math.round(d) })
      if (e.type === 'VO' && d <= MAJOR.volcKm) out.push({ key: `volc:${p.id}:${e.id}:${e.level}`, kind: 'volcano', placeId: p.id, city: p.city, lat: p.lat, lon: p.lon, name: e.title, level: e.level, d: Math.round(d) })
    }
  }
  return out
}
