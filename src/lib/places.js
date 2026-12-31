import { placeName, t } from '../i18n'
import { CITIES } from '../data/cities'
import { km } from './api'

export const LEVELS = ['continent', 'region', 'country', 'state', 'city']
export const citiesIn = (path) => CITIES.filter((c) => path.every((p, i) => c[LEVELS[i]] === p))
export const pathOfCity = (c) => LEVELS.map((l) => c[l]).filter(Boolean)
export const levelOf = (path) => (path.length === 0 ? 'world' : LEVELS[path.length - 1])

// Pretend-centre and radius of a set of cities (for map fitting, nearby hazards and area news)
export function areaGeometry(cities) {
  if (!cities.length) return { lat: 0, lon: 0, radiusKm: Infinity, bounds: [[-60, -180], [75, 180]] }
  const lat = cities.reduce((a, c) => a + c.lat, 0) / cities.length
  const lon = cities.reduce((a, c) => a + c.lon, 0) / cities.length
  const radiusKm = Math.max(...cities.map((c) => km(lat, lon, c.lat, c.lon)), 0)
  const lats = cities.map((c) => c.lat), lons = cities.map((c) => c.lon)
  const pad = cities.length === 1 ? 4 : 2
  return { lat, lon, radiusKm, bounds: [[Math.min(...lats) - pad, Math.min(...lons) - pad], [Math.max(...lats) + pad, Math.max(...lons) + pad]] }
}

// First visit: guess from the device time zone (no permission prompt, nothing leaves the device).
export function guessCityFromTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    const name = tz.split('/').pop().replace(/_/g, ' ')
    return CITIES.find((c) => c.city === name) ?? null
  } catch { return null }
}

export const nearestCity = (lat, lon) => CITIES.map((c) => ({ c, d: km(lat, lon, c.lat, c.lon) })).sort((a, b) => a.d - b.d)[0]

// Official national weather / disaster agencies, for places where we have no live feed.
export const NATIONAL = {
  'Sri Lanka': [{ name: 'Department of Meteorology', url: 'https://meteo.gov.lk' }, { name: 'Disaster Management Centre', url: 'https://www.dmc.gov.lk' }],
  India: [{ name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in' }],
  Pakistan: [{ name: 'Pakistan Meteorological Department', url: 'https://www.pmd.gov.pk' }],
  Bangladesh: [{ name: 'Bangladesh Meteorological Department', url: 'https://www.bmd.gov.bd' }],
  Japan: [{ name: 'Japan Meteorological Agency', url: 'https://www.jma.go.jp/jma/indexe.html' }],
  Singapore: [{ name: 'National Environment Agency', url: 'https://www.nea.gov.sg/weather' }],
  Thailand: [{ name: 'Thai Meteorological Department', url: 'https://www.tmd.go.th' }],
  Indonesia: [{ name: 'BMKG', url: 'https://www.bmkg.go.id' }],
  Philippines: [{ name: 'PAGASA', url: 'https://www.pagasa.dost.gov.ph' }],
  Australia: [{ name: 'Bureau of Meteorology warnings', url: 'http://www.bom.gov.au/australia/warnings/' }],
  'New Zealand': [{ name: 'MetService warnings', url: 'https://www.metservice.com/warnings/home' }],
  'South Africa': [{ name: 'South African Weather Service', url: 'https://www.weathersa.co.za' }],
  'United Kingdom': [{ name: 'Met Office warnings', url: 'https://www.metoffice.gov.uk/weather/warnings-and-advice/uk-warnings' }],
}
export const EUROPE = { name: 'MeteoAlarm (Europe)', url: 'https://meteoalarm.org' }
export const WMO = { name: 'WMO Severe Weather Information Centre', url: 'https://severeweather.wmo.int' }

// Where an event is, in words: the reported country/region if the source gives one, else the nearest tracked city, else open sea.
export function whereIs(lat, lon, reported) {
  if (reported) return String(reported)
  const n = nearestCity(lat, lon)
  return n && n.d <= 1200 ? t('gu.near', { name: placeName('city', n.c.city, n.c.country) + ', ' + placeName('country', n.c.country) }) : t('gu.sea')
}

// Where upwind air comes from, in words. The nearest tracked city (never the viewed place itself) carries its country, so another country is named:
// within 80 km "near Chennai, India"; within 250 km "150 km NW of Colombo, nearest tracked city Chennai, India"; beyond that just "150 km NW of Colombo".
export function describeOrigin(o, dir, label, center) {
  const here = center ? (c) => km(center.lat, center.lon, c.lat, c.lon) > 15 : () => true
  const n = CITIES.filter(here).map((c) => ({ c, d: km(o.lat, o.lon, c.lat, c.lon) })).sort((a, b) => a.d - b.d)[0]
  const name = n && placeName('city', n.c.city, n.c.country) + ', ' + placeName('country', n.c.country)
  if (n && n.d <= 80) return t('gu.near', { name })
  const where = { km: o.km, dir, place: label }
  return n && n.d <= 250 ? t('gu.haze.dirnear', { ...where, name }) : t('gu.haze.dir', where)
}
