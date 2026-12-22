// Japan Meteorological Agency (JMA) landslide warnings: parsing and matching.
// Shared by the Cloudflare Worker (worker/index.js) and the scheduled job (scripts/jma-landslide.mjs), so keep it dependency-free.
//
// Since 28 May 2026 JMA publishes landslide warnings as their own report type, "気象警報・注意報（Ｒ０６）（土砂）",
// with numbered alert levels (レベル２ 土砂災害注意報 = Level 2 advisory ...). Each report is a full snapshot of one forecast
// region: every municipality in it is listed with its current status (発表 issued / 継続 continuing / 解除 cancelled / なし none).
// The latest report of a region therefore describes the current state of all its municipalities.

export const JMA_TITLE = '（土砂）'
const MUNI_BLOCK = '<Warning type="気象警報・注意報（市町村等）">'

const tag = (s, t) => { const i = s.indexOf('<' + t + '>'); if (i < 0) return ''; const j = s.indexOf('</' + t + '>', i); return j < 0 ? '' : s.slice(i + t.length + 2, j).trim() }

// Level from the kind name. Only Level 2 (advisory) has been seen in live data so far, so the other names are matched by pattern.
export function jmaLevel(name) {
  const m = name.match(/レベル\s*([２-５2-5])/)
  if (m) { const c = m[1]; return c >= '２' && c <= '５' ? c.charCodeAt(0) - '０'.charCodeAt(0) : Number(c) }
  if (/特別警報/.test(name)) return 5
  if (/危険警報/.test(name)) return 4
  if (/警報/.test(name)) return 3
  return 2
}
export const JMA_LEVELS = {
  2: { level: 'yellow', title: 'Level 2 landslide advisory' },
  3: { level: 'orange', title: 'Level 3 landslide warning' },
  4: { level: 'red', title: 'Level 4 landslide danger warning' },
  5: { level: 'red', title: 'Level 5 landslide emergency warning' },
}

// Forecast-region code from a report URL (…_VPWW56_460040.xml -> "460040").
export const jmaRegion = (url) => (String(url).match(/_(\d+)\.xml/) || [])[1] || null

// One landslide report -> { t, office, title, headline, items:[{code,name,kind,status,level}] }. Only active municipality items are kept.
export function parseJmaLandslide(xml) {
  const ctl = xml.slice(0, Math.max(0, xml.indexOf('</Control>')))
  const hd = xml.slice(Math.max(0, xml.indexOf('<Head')), Math.max(0, xml.indexOf('</Head>')))
  const start = xml.indexOf(MUNI_BLOCK)
  const block = start < 0 ? '' : xml.slice(start, xml.indexOf('</Warning>', start))
  const items = []
  for (const it of block.split('<Item>').slice(1)) {
    const a = it.indexOf('<Area>')
    if (a < 0) continue
    const code = tag(it.slice(a), 'Code'), name = tag(it.slice(a), 'Name')
    for (const k of it.slice(0, a).split('<Kind>').slice(1)) {
      const body = k.split('<LastKind>')[0]
      const kind = tag(body, 'Name'), status = tag(body, 'Status')
      if (!kind || !/土砂/.test(kind) || /解除|なし/.test(status)) continue
      items.push({ code, name, kind, status, level: jmaLevel(kind) })
    }
  }
  return { t: tag(ctl, 'DateTime'), office: tag(ctl, 'PublishingOffice'), title: tag(hd, 'Title'), headline: tag(hd, 'Text'), items }
}

// JMA's 7-digit municipality code is the 5-digit national code + "00" (Shinjuku 13104 -> 1310400). Designated cities
// (Sapporo, Osaka ...) are reported as one city (or, for Yokohama, as parts such as 横浜市北部 = 1410011), not per ward.
const CITIES = ['01100', '04100', '11100', '12100', '14100', '14130', '14150', '15100', '22100', '22130', '23100', '26100', '27100', '27140', '28100', '33100', '34100', '40100', '40130', '43100']
export function jmaMatcher(muni) {
  const city = CITIES.find((c) => muni > c && Number(muni) - Number(c) < 30)
  return (code) => code === muni + '00' || (!!city && code.startsWith(city))
}

// regions: { [regionCode]: parsed report } -> alerts in the shape the app uses (see LANDSLIDE_FEEDS in worker/index.js).
export function jmaAlerts(regions, muni) {
  const match = jmaMatcher(muni), best = new Map()
  for (const r of Object.values(regions)) {
    for (const it of r.items || []) {
      if (!match(it.code)) continue
      const key = it.code
      if (!best.has(key) || best.get(key).it.level < it.level) best.set(key, { it, r })
    }
  }
  return [...best.values()].map(({ it, r }) => {
    const L = JMA_LEVELS[Math.min(5, Math.max(2, it.level))]
    return {
      id: `jma-${it.code}-${it.level}-${r.t}`, source: 'Japan Meteorological Agency', level: L.level, severity: L.level === 'yellow' ? 'watch' : L.level === 'orange' ? 'warning' : 'extreme',
      title: L.title, text: `${it.kind}${r.headline ? ' — ' + r.headline : ''} (${r.title || 'JMA'}, text in Japanese)`.slice(0, 600),
      area: it.en ? `${it.en} (${it.name})` : it.name, from: r.t || null, until: null, language: 'ja', url: 'https://www.jma.go.jp/bosai/warning/#lang=en',
    }
  })
}
