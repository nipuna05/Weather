const OM = 'https://api.open-meteo.com/v1/forecast'

export const MODELS = [
  { id: 'ecmwf_ifs025', label: 'ECMWF', note: 'European Centre for Medium-Range Weather Forecasts' },
  { id: 'gfs_global', label: 'GFS', note: 'NOAA (USA)' },
  { id: 'icon_global', label: 'DWD ICON', note: 'German Weather Service' },
  { id: 'gem_global', label: 'GEM', note: 'Environment Canada' },
]
export const METNO = { id: 'metno', label: 'MET Norway', note: 'Norwegian Meteorological Institute (separate provider)' }

async function getJson(url, opts) {
  const r = await fetch(url, opts)
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`)
  return r.json()
}

export async function fetchMain(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 16, past_days: 1,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,pressure_msl,cloud_cover,is_day',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,relative_humidity_2m,pressure_msl,uv_index',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,sunrise,sunset',
  })
  return getJson(`${OM}?${q}`)
}

// Same variables from several independent weather models in one request.
export async function fetchModels(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 7,
    hourly: 'temperature_2m,precipitation,wind_speed_10m',
    models: MODELS.map((m) => m.id).join(','),
  })
  return getJson(`${OM}?${q}`)
}

// MET Norway is a completely separate provider/model chain.
export async function fetchMetNo(lat, lon) {
  const d = await getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`)
  return d.properties.timeseries
}

export async function searchPlaces(name) {
  const d = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=8&language=en`)
  return (d.results ?? []).map((r) => ({
    id: `${r.name}|${r.country}|${r.id}`, city: r.name, state: r.admin1 ?? '', country: r.country ?? '',
    lat: r.latitude, lon: r.longitude,
  }))
}

export async function fetchCurrentMany(cities) {
  const q = new URLSearchParams({
    latitude: cities.map((c) => c.lat).join(','), longitude: cities.map((c) => c.lon).join(','),
    current: 'temperature_2m,wind_speed_10m,precipitation,weather_code', timezone: 'auto',
  })
  const d = await getJson(`${OM}?${q}`)
  const arr = Array.isArray(d) ? d : [d]
  return cities.map((c, i) => ({ ...c, ...arr[i].current }))
}

export async function fetchQuakes() {
  const d = await getJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson')
  return d.features.map((f) => ({
    id: f.id, mag: f.properties.mag, place: f.properties.place, time: f.properties.time, url: f.properties.url,
    lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2],
  })).sort((a, b) => b.mag - a.mag)
}

// Official US warnings (only returns data for US points; anywhere else it errors and we ignore it).
export async function fetchNws(lat, lon) {
  const d = await getJson(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { Accept: 'application/geo+json' } })
  return d.features.map((f) => ({
    id: f.id, event: f.properties.event, severity: f.properties.severity, headline: f.properties.headline,
    area: f.properties.areaDesc, ends: f.properties.ends || f.properties.expires, sender: f.properties.senderName,
  }))
}

export const km = (a, b, c, d) => {
  const r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(x))
}
