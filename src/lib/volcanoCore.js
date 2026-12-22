// Official volcano alert levels, normalised. Pure (no imports) so it can be tested in plain Node.
// sev: 3 = warning / eruption in progress, 2 = watch / minor eruption, 1 = advisory / unrest or a weekly report. 0 = nothing to show.
const USGS_SEV = { WARNING: 3, WATCH: 2, ADVISORY: 1 }
const cap = (s, n) => (s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s || '')

// USGS Volcano Hazards Program: volcanoes above normal (US).
export function usgsVolcano(list) {
  const out = []
  for (const v of Array.isArray(list) ? list : []) {
    const sev = USGS_SEV[String(v.alertLevel).toUpperCase()] ?? 0
    if (!sev || !Number.isFinite(Number(v.lat)) || !Number.isFinite(Number(v.long))) continue
    out.push({ id: `usgs:${v.volcanoCd}:${v.alertLevel}`, src: 'USGS Volcano Hazards Program', official: true, name: v.vName, country: 'United States', level: `${v.alertLevel} · ${v.colorCode}`, sev,
      text: cap(String(v.noticeSynopsis || '').replace(/^HVO\s+\S+\s+[A-Z/]+\s+-\s+/, ''), 360), lat: Number(v.lat), lon: Number(v.long), url: v.noticeUrl, time: Date.parse(String(v.sentUtc).replace(' ', 'T') + 'Z') || Date.now() })
  }
  return out
}

// GeoNet (GNS Science, New Zealand): alert level 0-5. 2 = moderate to heightened unrest, 3 = minor eruption, 4-5 = moderate/major eruption.
export function geonetVolcano(fc, now = Date.now()) {
  const out = []
  for (const f of fc?.features ?? []) {
    const p = f.properties ?? {}, lvl = Number(p.level), c = f.geometry?.coordinates
    if (!(lvl >= 2) || !Array.isArray(c)) continue
    out.push({ id: `geonet:${p.volcanoID}:${lvl}`, src: 'GeoNet (GNS Science)', official: true, name: p.volcanoTitle, country: 'New Zealand', level: `Level ${lvl} · ${p.acc}`, sev: lvl >= 4 ? 3 : lvl === 3 ? 2 : 1,
      text: cap([p.activity, p.hazards].filter(Boolean).join(' '), 360), lat: c[1], lon: c[0], url: `https://www.geonet.org.nz/volcano/${p.volcanoID}`, time: now })
  }
  return out
}

// Smithsonian/USGS weekly digest: only reports whose week ended in the last 14 days, always sev 1, never notified (a digest is not a warning).
export function gvpVolcano(items, now = Date.now()) {
  const out = []
  for (const i of Array.isArray(items) ? items : []) {
    if (!(now - i.reportEnd < 14 * 864e5)) continue
    out.push({ id: i.id, src: 'Smithsonian / USGS weekly report', official: false, weekly: true, name: i.name, country: i.country, level: i.kind === 'new' ? 'new activity' : 'continuing activity', sev: 1, text: cap(i.text, 360), lat: i.lat, lon: i.lon, url: i.url, time: i.reportEnd })
  }
  return out
}

// One entry per volcano: an official live source beats the weekly digest when both describe the same volcano (within 50 km).
const rad = Math.PI / 180
const dist = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2))
export function mergeVolcanoes(...lists) {
  const all = lists.flat().sort((a, b) => Number(b.official) - Number(a.official) || b.sev - a.sev), out = []
  for (const v of all) if (!out.some((o) => dist(o, v) < 50)) out.push(v)
  return out
}
