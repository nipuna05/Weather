import { CITIES } from '../data/cities'
import { getLang } from '../i18n'

// Link from the widget to the full app (same site, one folder up from widget.html) showing the same place.
export function appLink(place, tab) {
  const q = new URLSearchParams()
  if (place) {
    if (CITIES.some((c) => c.id === place.id)) q.set('c', place.id)
    else { q.set('lat', (+place.lat).toFixed(3)); q.set('lon', (+place.lon).toFixed(3)); q.set('n', place.city); if (place.country) q.set('cn', place.country); if (place.state) q.set('st', place.state) }
  }
  if (getLang() !== 'en') q.set('l', getLang())
  if (tab) q.set('t', tab)
  const s = q.toString()
  return new URL('./', location.href).href + (s ? '?' + s : '')
}
