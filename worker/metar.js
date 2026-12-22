// Airport weather observations (METAR) from the Aviation Weather Center (aviationweather.gov, US NOAA/NWS), used by the app to check
// fog forecasts against what is actually reported now. The AWC API sends no CORS headers, so the Worker reads it for the browser.
// Each station is returned once, with its newest report: { id, name, lat, lon, time, visM, wx, temp, dewp }.
//   visM = visibility in metres (null when the station does not report it); wx = present-weather codes such as "FG", "BR", "-RA".

const MILE = 1609.34
export function visibilityM(v) { // AWC gives statute miles: a number, or a string such as "10+" / "6+" (meaning at least that much)
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * MILE)
  if (typeof v === 'string') { const n = parseFloat(v.replace('+', '')); if (Number.isFinite(n)) return Math.round(n * MILE) }
  return null
}

export function metarStations(records, now = Date.now()) {
  const best = new Map()
  for (const r of Array.isArray(records) ? records : []) {
    const t = Number(r.obsTime) * 1000
    if (!r.icaoId || !Number.isFinite(t) || now - t > 4 * 3600e3 || t > now + 30 * 60e3) continue // only reports from the last 4 hours
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) continue
    const o = best.get(r.icaoId)
    if (!o || t > o.t) best.set(r.icaoId, { t, r })
  }
  return [...best.values()].map(({ t, r }) => ({
    id: r.icaoId, name: String(r.name || r.icaoId).replace(/,\s*[A-Z]{2}(,\s*[A-Z]{2})?$/, ''), lat: r.lat, lon: r.lon, time: new Date(t).toISOString(),
    visM: visibilityM(r.visib), wx: String(r.wxString || '').trim(), temp: Number.isFinite(r.temp) ? r.temp : null, dewp: Number.isFinite(r.dewp) ? r.dewp : null,
  })).sort((a, b) => a.id.localeCompare(b.id))
}

export const metarBox = (lat, lon, radiusKm) => { // [south, west, north, east]
  const dLat = radiusKm / 111, dLon = radiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((x, i) => Math.max(i % 2 ? -180 : -90, Math.min(i % 2 ? 180 : 90, x)).toFixed(2))
}
