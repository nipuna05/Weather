// Builds cap-world.json: current official weather warnings from national CAP feeds (WMO Alert Hub sources + Brazil INMET) for the Cloudflare Worker route /cap.
// Run by .github/workflows/cap-world.yml; usage: node scripts/cap-world.mjs <output.json>
// Why a job and not the Worker: the Worker's free plan has 10 ms CPU, too little to fetch ~25 feeds and parse their XML.
import { writeFileSync } from 'node:fs'
import { parseRss, parseCap, dropReplaced, inmetAlerts, thin, WORLD_SOURCES } from '../worker/cap.js'

const UA = 'SkyPulse-cap (+https://github.com/nipuna05/Weather)'
const out = process.argv[2] || 'cap-world.json'
const get = async (url, ms = 25000) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms), redirect: 'follow' })
  if (!r.ok) throw new Error(`${url} -> ${r.status}`)
  return r
}
const pool = async (items, n, fn) => { const res = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]) } })); return res }

const now = Date.now()
const sources = [], alerts = []
await pool(WORLD_SOURCES, 6, async (s) => {
  const row = { id: s.id, cc: s.cc, country: s.country, agency: null, ok: false, items: 0, alerts: 0 }
  sources.push(row)
  try {
    const list = parseRss(await (await get(`https://cap-sources.s3.amazonaws.com/${s.id}/rss.xml`)).text())
    row.items = list.length
    const parsed = []
    // newest items first would need dates; the hub lists the latest alerts only, so read each (max 40)
    for (const it of list.slice(0, 40)) {
      try { const a = parseCap(await (await get(it.link)).text(), { cc: s.cc, url: it.link }); if (a) parsed.push(a) } catch { /* one broken file must not hide the others */ }
    }
    const keep = dropReplaced(parsed).filter((a) => !a.until || Date.parse(a.until) > now - 3600e3)
    for (const a of keep) { a.polygons = a.polygons.map((p) => thin(p)); a.country = s.country }
    row.agency = keep[0]?.agency ?? null; row.alerts = keep.length; row.ok = true
    alerts.push(...keep)
  } catch (e) { row.error = String(e.message || e).slice(0, 120) }
})
// Brazil INMET: active warnings as JSON with polygons
{
  const row = { id: 'inmet', cc: 'br', country: 'Brazil', agency: 'INMET', ok: false, items: 0, alerts: 0 }
  sources.push(row)
  try {
    const fetchInmet = () => get('https://apiprevmet3.inmet.gov.br/avisos/ativos', 60000).then((r) => r.json())
    const j = await fetchInmet().catch(() => fetchInmet()) // INMET is slow and sometimes drops the first connection: one plain retry
    const a = inmetAlerts(j).filter((x) => !x.until || Date.parse(x.until) > now - 3600e3)
    row.items = (j.hoje?.length || 0) + (j.futuro?.length || 0); row.alerts = a.length; row.ok = true
    a.forEach((x) => { x.country = 'Brazil' })
    alerts.push(...a)
  } catch (e) { row.error = String(e.message || e).slice(0, 60) + (e.cause ? ' (' + String(e.cause.code || e.cause.message || e.cause).slice(0, 60) + ')' : '') }
}
sources.sort((a, b) => a.country.localeCompare(b.country))
const failed = sources.filter((s) => !s.ok)
if (failed.length === sources.length) { console.error('every source failed'); process.exit(1) } // keep the previous snapshot rather than publish an empty one
const doc = { checked: new Date(now).toISOString().slice(0, 10), generated: new Date(now).toISOString(), sources, alerts }
writeFileSync(out, JSON.stringify(doc))
console.log(`sources ${sources.length - failed.length}/${sources.length} ok, alerts ${alerts.length}, ${(JSON.stringify(doc).length / 1024).toFixed(0)} KB`)
for (const s of sources) console.log(s.ok ? 'ok  ' : 'FAIL', s.country.padEnd(18), `${s.items} items, ${s.alerts} alerts`, s.error || '')
