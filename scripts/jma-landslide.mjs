// Builds landslide-jp.json: the current state of JMA's landslide warnings, per forecast region.
// JMA's fast feed (extra.xml) only reaches back ~10 hours, but a warning can last longer than that without a new report,
// so this reads the week-long feed (extra_l.xml, ~3 MB: too heavy for a free Cloudflare Worker) once every few minutes.
// The Worker combines this file with the fast feed for anything newer. Usage: node scripts/jma-landslide.mjs <out.json>
import { writeFileSync } from 'node:fs'
import { JMA_TITLE, jmaRegion, parseJmaLandslide } from '../worker/jma.js'

const FEED = 'https://www.data.jma.go.jp/developer/xml/feed/extra_l.xml'
const get = async (url, type) => {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { 'user-agent': 'SkyPulse-landslide-job' } }); if (r.ok) return type === 'json' ? r.json() : r.text(); throw new Error(url + ' ' + r.status) } catch (e) { if (i === 2) throw e; await new Promise((s) => setTimeout(s, 2000)) }
  }
}

const feed = await get(FEED)
const entries = feed.split('<entry>').slice(1).map((e) => ({ title: (e.match(/<title>([^<]*)/) || [])[1] || '', updated: (e.match(/<updated>([^<]*)/) || [])[1] || '', url: (e.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '' }))
  .filter((e) => e.title.includes(JMA_TITLE) && e.url)
if (!entries.length) console.warn('No landslide reports in the last week')

const newest = new Map()
for (const e of entries) { const r = jmaRegion(e.url); if (r && (!newest.has(r) || newest.get(r).updated < e.updated)) newest.set(r, e) }

// English municipality names for the alert text
const area = await get('https://www.jma.go.jp/bosai/common/const/area.json', 'json').catch(() => null)
const en = (code) => area?.class20s?.[code]?.enName

const regions = {}
for (const [r, e] of [...newest].sort()) {
  const p = parseJmaLandslide(await get(e.url))
  regions[r] = { ...p, items: p.items.map((i) => ({ ...i, en: en(i.code) })) }
}
// landslideTime = newest landslide report seen. The Worker treats only reports newer than this as "not in the snapshot yet".
// (Deliberately not a "generated at" time, so the file only changes, and is only committed, when a landslide report changes.)
const landslideTime = entries.map((e) => e.updated).sort().pop() || null
const out = { source: 'Japan Meteorological Agency', landslideTime, regions }
writeFileSync(process.argv[2], JSON.stringify(out, null, 1))
const active = Object.values(regions).reduce((n, r) => n + r.items.length, 0)
console.log(`${Object.keys(regions).length} regions with landslide reports in the last week, ${active} active municipality warnings, newest report ${landslideTime}`)
