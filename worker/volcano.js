// Smithsonian / USGS Weekly Volcanic Activity Report (volcano.si.edu): a worldwide digest of what national volcano agencies reported that week
// (Indonesia, Philippines, Japan, Italy, Chile ...). It is a WEEKLY digest, not a live warning, and the feed can lag: every item carries its report period
// so the app can show how old it is. No CORS header, hence the Worker.
const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 }
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
const strip = (s) => decode(decode(s)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

// "Report for 26 November-2 December 2026" / "28 December 2026-3 January 2027" -> end of the period (UTC ms), or null
export function reportEnd(title) {
  const m = /Report for\s+(.+?)(?:\s+-\s+|$)/.exec(title)
  if (!m) return null
  const parts = m[1].split(/\s*[-–]\s*/)
  const e = /(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/.exec(parts[parts.length - 1])
  if (!e || MONTHS[e[2].toLowerCase()] == null) return null
  const year = Number(e[3] ?? (/(\d{4})/.exec(m[1]) || [])[1])
  return Number.isFinite(year) ? Date.UTC(year, MONTHS[e[2].toLowerCase()], Number(e[1]), 23, 59) : null
}

export function parseGvp(xml) {
  const out = []
  for (const it of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = it[1], title = strip((/<title>([\s\S]*?)<\/title>/.exec(b) || [])[1] || '')
    const m = /^(.+?)\s*\(([^)]+)\)\s*-\s*Report for/.exec(title)
    if (!m) continue
    const pt = /<georss:point>\s*(-?[\d.]+)\s+(-?[\d.]+)\s*</.exec(b), end = reportEnd(title)
    if (!pt || end == null) continue
    out.push({
      id: 'gvp:' + m[1].trim() + ':' + end, name: m[1].trim(), country: m[2].trim(), lat: Number(pt[1]), lon: Number(pt[2]), reportEnd: end,
      kind: /New Eruptive Activity/i.test(title) ? 'new' : /Continuing/i.test(title) ? 'continuing' : 'other',
      text: strip((/<description>([\s\S]*?)<\/description>/.exec(b) || [])[1] || '').slice(0, 700),
      url: 'https://volcano.si.edu/reports_weekly.cfm',
    })
  }
  return out
}
