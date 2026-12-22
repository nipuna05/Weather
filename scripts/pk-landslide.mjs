// Builds landslide-pk.json: landslide risk named in NDMA Pakistan's latest weather advisories (PDFs listed on https://ndma.gov.pk/advisories).
// Only the "likely impacts" sentence that names districts is kept (worker/pakistan.js); the safety checklists are ignored.
// `checked` is the UTC date of the run, so the Worker can refuse to call an old snapshot "all clear". Usage: node scripts/pk-landslide.mjs <out.json>
import { writeFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { parseNdma } from '../worker/pakistan.js'

const PAGE = 'https://www.ndma.gov.pk/advisories'
const UA = 'SkyPulse-landslide-job (+https://github.com/nipuna05/Weather)'
const get = async (url, as) => {
  let last
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(60000) }); if (r.ok) return as === 'buf' ? new Uint8Array(await r.arrayBuffer()) : r.text(); last = new Error(url + ' ' + r.status) } catch (e) { last = e }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)))
  }
  throw last
}
async function pdfText(buf) {
  const doc = await getDocument({ data: buf, useSystemFonts: true }).promise
  let out = ''
  for (let i = 1; i <= Math.min(doc.numPages, 4); i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ') + '\n' // the forecast and impacts are on the first pages
  return out
}

const html = await get(PAGE)
const links = [...new Set([...html.matchAll(/href="(https?:\/\/[^"]*\/storage\/advisories\/[^"]+\.pdf)"/g)].map((m) => m[1]))].slice(0, 5)
if (!links.length) throw new Error('no advisory links found on ' + PAGE)
const advisories = []
let read = 0
for (const url of links) {
  try {
    const a = parseNdma(await pdfText(await get(url, 'buf')), url)
    read++
    if (a && a.impacts.length) advisories.push(a)
  } catch (e) { console.warn('skipped', url, String(e.message || e)) }
}
if (!read) throw new Error('no advisory could be read')
const out = { checked: new Date().toISOString().slice(0, 10), read, advisories }
writeFileSync(process.argv[2], JSON.stringify(out, null, 1))
console.log(`read ${read} of ${links.length} advisories, ${advisories.length} name landslide risk`)
