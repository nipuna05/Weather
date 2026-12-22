import { airSummary } from './airCore'
import { seaSummary } from './seaCore'
import { trackRecord } from './trackCore'

const memo = new Map()
const once = (key, ttl, fn) => { const h = memo.get(key); if (h && Date.now() - h.t < ttl) return h.p; const p = fn().catch((e) => { memo.delete(key); throw e }); memo.set(key, { t: Date.now(), p }); return p }
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u.split('?')[0]); return r.json() }
const k = (lat, lon) => lat.toFixed(2) + ',' + lon.toFixed(2)

export const fetchAir = (lat, lon) => once('air:' + k(lat, lon), 600000, async () => airSummary(await get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto&forecast_days=2`), lat, lon))
export const fetchSea = (lat, lon) => once('sea:' + k(lat, lon), 1800000, async () => seaSummary(await get(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_period,wave_direction,swell_wave_height&timezone=auto&forecast_days=3`)))
export const fetchTrack = (lat, lon) => once('trk:' + k(lat, lon), 6 * 3600e3, async () => {
  const d = await get(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,temperature_2m_previous_day1,precipitation,precipitation_previous_day1&past_days=30&forecast_days=1&timezone=auto`)
  return trackRecord(d.hourly, d.hourly.time[d.hourly.time.length - 1].slice(0, 10))
})
