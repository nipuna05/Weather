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
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,relative_humidity_2m,pressure_msl,uv_index,visibility',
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

export const km = (a, b, c, d) => {
  const r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(x))
}

// Current weather + today's range for many places in one request (area dashboards)
export async function fetchAreaWeather(cities) {
  const out = []
  for (let i = 0; i < cities.length; i += 60) {
    const part = cities.slice(i, i + 60)
    const q = new URLSearchParams({
      latitude: part.map((c) => c.lat).join(','), longitude: part.map((c) => c.lon).join(','), timezone: 'auto', forecast_days: 1,
      current: 'temperature_2m,apparent_temperature,wind_speed_10m,precipitation,weather_code,relative_humidity_2m',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
      hourly: 'visibility',
    })
    const d = await getJson(`${OM}?${q}`)
    const arr = Array.isArray(d) ? d : [d]
    part.forEach((c, k) => {
      const x = arr[k]
      const nowH = Math.min(23, new Date(Date.now() + x.utc_offset_seconds * 1000).getUTCHours())
      out.push({ ...c, ...x.current, hi: x.daily.temperature_2m_max[0], lo: x.daily.temperature_2m_min[0], rainProb: x.daily.precipitation_probability_max[0], rainSum: x.daily.precipitation_sum[0], vis: x.hourly?.visibility?.[nowH] ?? null })
    })
  }
  return out
}
