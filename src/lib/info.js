// Place facts for country / province / city / region: Wikipedia (summary) + Wikidata (numbers).
import { getLang } from '../i18n'

const cache = new Map()
const memo = (k, fn) => {
  if (!cache.has(k)) cache.set(k, fn().catch((e) => { cache.delete(k); throw e }))
  return cache.get(k)
}
async function j(url, opts) {
  const r = await fetch(url, opts)
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`)
  return r.json()
}
const enc = encodeURIComponent

const wikiSearch = (q) => memo('s:' + q, async () => {
  const d = await j(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${enc(q)}&limit=1&format=json&origin=*`)
  return d[1][0] ?? null
})
const summary = async (lang, title) => {
  const d = await j(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${enc(title.replace(/ /g, '_'))}`)
  if (d.type === 'disambiguation' || !d.extract) throw new Error('no usable summary')
  return { title: d.title, extract: d.extract, thumb: d.thumbnail?.source, qid: d.wikibase_item, url: d.content_urls?.desktop?.page, lang }
}
const localTitle = (qid, lang) => memo(`lt:${qid}:${lang}`, async () => {
  const d = await j(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=sitelinks&sitefilter=${lang}wiki&format=json&origin=*`)
  return d.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title ?? null
})

// Article in the user's language when it exists, English otherwise (flagged via fallbackEn).
async function article(enTitle, lang) {
  const en = await memo(`a:${enTitle}`, () => summary('en', enTitle))
  if (lang === 'en' || !en.qid) return { ...en, fallbackEn: false }
  const lt = await localTitle(en.qid, lang).catch(() => null)
  if (lt) { try { return { ...(await summary(lang, lt)), qid: en.qid, fallbackEn: false } } catch { /* use English */ } }
  return { ...en, fallbackEn: true }
}

// The flag from Wikidata's "flag image" statement (P41): the current, non-historical one. (Wikipedia's lead image is usually the flag but is sometimes an emblem or a map, e.g. Nepal.)
const NOT_THE_FLAG = /ensign|merchant|civil|naval|war flag|standard|banner|pantone/i
const flagUrl = (qid) => memo('fl:' + qid, async () => {
  const d = await j(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=P41&format=json&origin=*`)
  const cl = (d.claims?.P41 || []).filter((c) => c.rank !== 'deprecated' && !c.qualifiers?.P582 && typeof c.mainsnak?.datavalue?.value === 'string') // P582 = end time: an old flag
  const rank = (c) => (c.rank === 'preferred' ? 0 : 1)
  const pick = [...cl.filter((c) => !NOT_THE_FLAG.test(c.mainsnak.datavalue.value)), ...cl].sort((a, b) => rank(a) - rank(b))[0]
  return pick ? `https://commons.wikimedia.org/wiki/Special:FilePath/${enc(pick.mainsnak.datavalue.value)}?width=240` : null
})

// Numbers from Wikidata: best-ranked statements only; area/elevation normalised to m².
function factsQuery(qid, lang) {
  // Labels: local language first, English as fallback (the label SERVICE returns nothing inside grouped queries).
  const lbl = (v) => `OPTIONAL { ?${v} rdfs:label ?${v}1 . FILTER(LANG(?${v}1) = "${lang}") } OPTIONAL { ?${v} rdfs:label ?${v}2 . FILTER(LANG(?${v}2) = "en") } BIND(COALESCE(?${v}1, ?${v}2) AS ?${v}L)`
  return `SELECT (GROUP_CONCAT(DISTINCT ?capL;separator="|") AS ?capital) (SAMPLE(?pop) AS ?population) (SAMPLE(?areaM2) AS ?area) (GROUP_CONCAT(DISTINCT ?curL;separator="|") AS ?currencies) (GROUP_CONCAT(DISTINCT ?lgL;separator="|") AS ?languages) (SAMPLE(?code) AS ?calling) (SAMPLE(?elevM) AS ?elevation) WHERE {
  VALUES ?e { wd:${qid} }
  OPTIONAL { ?e wdt:P36 ?cap. ${lbl('cap')} }
  OPTIONAL { ?e wdt:P1082 ?pop }
  OPTIONAL { ?e p:P2046 ?as. ?as a wikibase:BestRank; psn:P2046/wikibase:quantityAmount ?areaM2 }
  OPTIONAL { ?e wdt:P38 ?cur. ${lbl('cur')} }
  OPTIONAL { ?e wdt:P37 ?lg. ${lbl('lg')} }
  OPTIONAL { ?e wdt:P474 ?code }
  OPTIONAL { ?e p:P2044 ?es. ?es a wikibase:BestRank; psn:P2044/wikibase:quantityAmount ?elevM }
}`
}
const facts = (qid, lang) => memo(`f:${qid}:${lang}`, async () => {
  const d = await j(`https://query.wikidata.org/sparql?format=json&query=${enc(factsQuery(qid, lang))}`, { headers: { Accept: 'application/sparql-results+json' } })
  const b = d.results.bindings[0] ?? {}
  const v = (k) => (b[k] && b[k].value !== '' ? b[k].value : null)
  const list = (k) => (v(k) ? v(k).split('|').filter(Boolean) : [])
  return { capital: list('capital'), population: v('population') && Math.round(+v('population')), areaKm2: v('area') && +v('area') / 1e6, currencies: list('currencies'), languages: list('languages'), calling: v('calling'), elevation: v('elevation') && +v('elevation') }
})

const REGION_WIKI = { 'Australia & NZ': 'Australasia', 'Pacific Islands': 'Pacific Islands', 'Antarctic Research': 'Antarctica', 'South America': 'South America' }

// level: 'continent' | 'region' | 'country' | 'state' | 'city'
export function titleQuery(level, p) {
  switch (level) {
    case 'continent': return p.continent
    case 'region': return REGION_WIKI[p.region] ?? p.region
    case 'country': return p.country
    case 'state': return p.country === 'Sri Lanka' ? `${p.state} Province, Sri Lanka` : `${p.state} ${p.country}`
    case 'city': return p.city === p.country ? p.city : `${p.city} ${p.country}`
    default: return null
  }
}

export async function placeInfo(level, p) {
  const lang = getLang()
  const q = titleQuery(level, p)
  if (!q) return null
  let title = q
  // Direct titles (continent/country) resolve through redirects; the rest need a search to find the exact article.
  if (level === 'state' || level === 'city' || level === 'region') title = (await wikiSearch(q).catch(() => null)) ?? q
  const art = await article(title, lang)
  const [f, flag] = await Promise.all([art.qid ? facts(art.qid, lang).catch(() => null) : null, (level === 'country' || level === 'state') && art.qid ? flagUrl(art.qid).catch(() => null) : null])
  return { ...art, facts: f, flag }
}
