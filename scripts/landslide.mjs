// Reads the latest NBRO "Landslide Early Warning" PDFs published by the Disaster Management Centre (Sri Lanka)
// and writes them as JSON, with the districts and divisional secretariats at each warning level.
// Usage: node scripts/landslide.mjs [outFile]   (run by .github/workflows/landslide.yml)
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import fs from 'node:fs'

const DMC = 'https://www.dmc.gov.lk'
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; SkyPulse/1.0)' }
const decode = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

export async function listReports() {
  const r = await fetch(`${DMC}/index.php?option=com_dmcreports&view=reports&Itemid=273&report_type_id=5&lang=en`, { headers: UA })
  if (!r.ok) throw new Error('listing ' + r.status)
  const html = await r.text(), out = []
  for (const m of html.matchAll(/<tr class="rowdate_\d">([\s\S]*?)<\/tr>/g)) {
    const td = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1])
    const href = (m[1].match(/href="([^"]+)"/) || [])[1]
    if (href && /^\d{4}-\d\d-\d\d$/.test(decode(td[1] || ''))) out.push({ title: decode(td[0]), date: decode(td[1]), time: decode(td[2]), url: new URL(href.replace(/&amp;/g, '&'), DMC).href })
  }
  return out
}

const LEVELS = ['yellow', 'amber', 'red']
const SHIFT = /[↑↓]+/g

// Text items with positions -> { messageId, update, validFrom, validTo, districts }
export async function parseReport(buf) {
  const doc = await getDocument({ data: new Uint8Array(buf), useSystemFonts: true, verbosity: 0 }).promise
  const items = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent()
    for (const it of tc.items) if (it.str.trim()) items.push({ p, x: it.transform[4], y: vp.height - it.transform[5], w: it.width, s: it.str.trim() })
  }
  const all = items.map((i) => i.s).join(' ')
  const messageId = (all.match(/Message ID\s*:\s*(LEWM-[\w-]+)/) || [])[1] || null
  const upd = (all.match(/Update\s*:\s*(\d+)\s*th|(\d+)\s*th\s*update/i) || [])
  const v = all.match(/From\s+(\d\d):(\d\d)\s*hrs\.?\s*on\s+(\d\d)\.(\d\d)\.(\d{4})\s+To\s+(\d\d):(\d\d)\s*hrs\.?\s*on\s+(\d\d)\.(\d\d)\.(\d{4})/)
  const iso = (hh, mm, d, mo, y) => `${y}-${mo}-${d}T${hh}:${mm}:00+05:30`
  const validFrom = v ? iso(v[1], v[2], v[3], v[4], v[5]) : null, validTo = v ? iso(v[6], v[7], v[8], v[9], v[10]) : null

  // The table is on the page that has the three level headers.
  const hdr = LEVELS.map((l, k) => items.find((i) => new RegExp(`Level\\s*${k + 1}`).test(i.s) && i.s.includes(l[0].toUpperCase() + l.slice(1))))
  if (hdr.some((h) => !h)) return { messageId, update: Number(upd[1] || upd[2]) || null, validFrom, validTo, districts: [], noTable: true }
  const tbl = items.filter((i) => i.p === hdr[0].p && i.y > hdr[0].y + 6)
  const end = tbl.find((i) => /^Note:?$/.test(i.s) || /^\*?newly added/i.test(i.s) || /^Special Note/.test(i.s))
  const rows = end ? tbl.filter((i) => i.y < end.y - 2) : tbl
  const centers = hdr.map((h) => h.x + h.w / 2)
  const cut = [(centers[0] + centers[1]) / 2, (centers[1] + centers[2]) / 2]
  const col = (x) => (x < cut[0] ? 0 : x < cut[1] ? 1 : 2)

  // District labels sit at the far left; a label is vertically centred in its row and may wrap onto two lines.
  const labels = []
  for (const n of rows.filter((i) => i.x < 90).sort((a, b) => a.y - b.y)) {
    const last = labels[labels.length - 1]
    if (last && n.y - last.y2 <= 16) { last.name += ' ' + n.s; last.y2 = n.y; last.y = (last.y1 + n.y) / 2 } else labels.push({ name: n.s, y: n.y, y1: n.y, y2: n.y })
  }
  if (!labels.length) return { messageId, update: Number(upd[1] || upd[2]) || null, validFrom, validTo, districts: [] }
  // Each district's block of divisional secretariats ends with the standard "...surrounding areas." note.
  const body = rows.filter((i) => i.x >= 90).sort((a, b) => a.y - b.y || a.x - b.x)
  const blocks = []; let cur = []
  for (const it of body) {
    cur.push(it)
    if (/^surrounding areas\.?$/i.test(it.s)) { blocks.push(cur); cur = [] }
  }
  if (cur.length) blocks.push(cur)
  const BOILER = /^(Divisional Secretariat|Division\(s\)|\(DSD\)|surrounding areas\.?)/i
  const out = new Map()
  for (const blk of blocks) {
    const mid = (blk[0].y + blk[blk.length - 1].y) / 2
    const lab = labels.reduce((m, l) => (Math.abs(l.y - mid) < Math.abs(m.y - mid) ? l : m))
    const d = out.get(lab.name) || { district: lab.name.replace(/\s+/g, ' '), levels: { yellow: [], amber: [], red: [] } }
    out.set(lab.name, d)
    for (const it of blk) if (!BOILER.test(it.s)) d.levels[LEVELS[col(it.x)]].push(it.s)
  }
  const clean = (arr) => arr.flatMap((line) => line.replace(/\band\b/gi, ',').split(',')).map((x) => x.trim()).filter(Boolean)
    .map((x) => ({ name: x.replace(/^\*\s*/, '').replace(SHIFT, '').replace(/_/g, ' ').trim(), fresh: /^\*/.test(x) || undefined, shift: (x.match(SHIFT) || [])[0] || undefined }))
    .filter((x) => x.name && !BOILER.test(x.name) && !/^\*$/.test(x.name))
  const districts = [...out.values()]
  for (const d of districts) for (const l of LEVELS) d.levels[l] = clean(d.levels[l])
  return { messageId, update: Number(upd[1] || upd[2]) || null, validFrom, validTo, districts: districts.filter((d) => LEVELS.some((l) => d.levels[l].length)) }
}

export async function build(count = 1) {
  const list = await listReports()
  const out = []
  for (const rep of list.slice(0, count)) {
    const r = await fetch(rep.url, { headers: UA })
    if (!r.ok) throw new Error('pdf ' + r.status)
    const parsed = await parseReport(Buffer.from(await r.arrayBuffer()))
    const issued = `${rep.date}T${rep.time}:00+05:30`
    out.push({ ...parsed, issued, validFrom: parsed.validFrom || issued, validTo: parsed.validTo || new Date(Date.parse(issued) + 24 * 3600e3).toISOString(), url: rep.url })
  }
  return out
}

if (process.argv[1] && process.argv[1].endsWith('landslide.mjs')) {
  const n = Number(process.env.COUNT || 1)
  const reports = await build(n)
  const data = { source: 'NBRO Landslide Early Warning, published by the Disaster Management Centre of Sri Lanka', latest: reports[0], previous: reports.slice(1) }
  const file = process.argv[2]
  if (file) fs.writeFileSync(file, JSON.stringify(data, null, 1)); else console.log(JSON.stringify(data, null, 1))
}
