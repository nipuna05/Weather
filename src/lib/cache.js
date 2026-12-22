// Last good forecast per place, so a dropped connection shows the saved forecast (clearly marked) instead of an empty error. Keeps the 3 most recent places.
const KEY = 'fc-cache-v1', MAX = 3
const id = (lat, lon) => lat.toFixed(2) + ',' + lon.toFixed(2)
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
export function saveForecast(lat, lon, main) {
  const all = read(); all[id(lat, lon)] = { t: Date.now(), main }
  const keep = Object.entries(all).sort((a, b) => b[1].t - a[1].t).slice(0, MAX)
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep))) } catch { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep.slice(0, 1)))) } catch { /* storage full or blocked */ } }
}
export function loadForecast(lat, lon) {
  const h = read()[id(lat, lon)]
  return h && Date.now() - h.t < 3 * 86400e3 ? h : null // older than 3 days is not worth showing
}
