import { METEOALARM_URL } from './warnings'
import { usgsVolcano, geonetVolcano, gvpVolcano, mergeVolcanoes } from './volcanoCore'

const cache = { t: 0, p: null }
async function get(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`); return r.json() }

// Official volcano alert levels. USGS and GeoNet are live and callable from a browser; the Smithsonian weekly digest (worldwide) goes through the Worker.
// Resolves to { items, failed: [source names] } and never throws: a source that is down is listed, not hidden.
export function fetchVolcanoAlerts() {
  if (cache.p && Date.now() - cache.t < 600000) return cache.p
  cache.t = Date.now()
  cache.p = (async () => {
    const jobs = [
      ['USGS', get('https://volcanoes.usgs.gov/vsc/api/volcanoApi/elevated').then(usgsVolcano)],
      ['GeoNet', get('https://api.geonet.org.nz/volcano/val').then((d) => geonetVolcano(d))],
      ...(METEOALARM_URL ? [['Smithsonian', get(`${METEOALARM_URL}/volcano`).then((d) => gvpVolcano(d.items))]] : []),
    ]
    const res = await Promise.allSettled(jobs.map((j) => j[1]))
    return { items: mergeVolcanoes(...res.filter((r) => r.status === 'fulfilled').map((r) => r.value)), failed: jobs.filter((_, i) => res[i].status === 'rejected').map((j) => j[0]) }
  })()
  return cache.p
}
