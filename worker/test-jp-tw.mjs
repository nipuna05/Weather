// Offline tests for the Japan (JMA) and Taiwan (NCDR / SWCB) landslide feeds, with mocked network answers.
// The XML mirrors the real JMA "（土砂）" report structure (captured 2026-12-20) and the real NCDR CAP 1.2 layout.
// Run: node worker/test-jp-tw.mjs
import w from './index.js'

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')
const NOW = Date.now()
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }

// ---- JMA fixtures ----
const jmaReport = ({ t, title = '沖縄本島地方土砂災害警報・注意報', headline = '本島中南部では、土砂災害に注意してください。', items }) => `<?xml version="1.0" encoding="UTF-8"?>
<Report xmlns="http://xml.kishou.go.jp/jmaxml1/"><Control><Title>気象警報・注意報（Ｒ０６）（土砂）</Title><DateTime>${t}</DateTime><Status>通常</Status><EditorialOffice>沖縄気象台</EditorialOffice><PublishingOffice>沖縄気象台</PublishingOffice></Control>
<Head xmlns="http://xml.kishou.go.jp/jmaxml1/informationBasis1/"><Title>${title}</Title><Headline><Text>${headline}</Text></Headline></Head>
<Body><Warning type="気象警報・注意報（市町村等をまとめた地域等）"><Item><Kind><Name>レベル２土砂災害注意報</Name><Code>29</Code><Status>継続</Status></Kind><Area><Name>本島中南部</Name><Code>471001</Code></Area></Item></Warning>
<Warning type="気象警報・注意報（市町村等）">${items.map(([code, name, kind, status]) => kind
    ? `<Item><Kind><Name>${kind}</Name><Code>29</Code><Status>${status}</Status><LastKind><Name>${kind}</Name><Code>29</Code></LastKind></Kind><Area><Name>${name}</Name><Code>${code}</Code></Area></Item>`
    : `<Item><Kind><Status>発表警報・注意報はなし</Status></Kind><Area><Name>${name}</Name><Code>${code}</Code></Area></Item>`).join('')}</Warning></Body></Report>`
const L2 = 'レベル２土砂災害注意報', L3 = 'レベル３土砂災害警報', L4 = 'レベル４土砂災害危険警報'
const entry = (t, url) => `<entry><title>気象警報・注意報（Ｒ０６）（土砂）</title><id>${url}</id><updated>${t}</updated><link type="application/xml" href="${url}"/></entry>`
const T1 = iso(NOW - 5 * 3600e3), T2 = iso(NOW - 600e3)
const fastFeed = (entries) => `<?xml version="1.0"?><feed><title>fast</title><entry><title>気象警報・注意報（Ｈ２７）</title><updated>${T2}</updated><link href="https://x/other_VPWW54_130000.xml"/></entry>${entries.join('')}</feed>`

let net = {}
globalThis.fetch = async (url) => {
  url = String(url)
  for (const [prefix, h] of Object.entries(net)) if (url.startsWith(prefix)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h }
  return new Response('not mocked: ' + url, { status: 599 })
}
// every mocked answer is built fresh per request (a Response body can only be read once)
const R = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const ok = (body) => () => R(body)
const bad = (status, body = '') => () => R(body, status)
const call = async (lat, lon, country = null) => {
  const req = new Request(`https://x/landslide?lat=${lat}&lon=${lon}`)
  if (country) Object.defineProperty(req, 'cf', { value: { country } }) // Cloudflare adds the viewer's country
  return (await w.fetch(req, { ALLOWED_ORIGINS: '*' })).json()
}
const GSI = 'https://mreversegeocoder.gsi.go.jp/'
const SNAP = 'https://raw.githubusercontent.com/nipuna05/Weather/data/landslide-jp.json'
const FAST = 'https://www.data.jma.go.jp/developer/xml/feed/extra.xml'
const naha = (url) => (url.includes('lat=26.2') ? R({ results: { muniCd: '47201' } }) : url.includes('lat=35.6') ? R({ results: { muniCd: '13104' } }) : url.includes('lat=35.4') ? R({ results: { muniCd: '14104' } }) : R({}))
const snapshot = (regions, landslideTime = T1) => ({ source: 'JMA', landslideTime, regions })
const parsed = (t, items) => ({ t, office: '沖縄気象台', title: '沖縄本島地方土砂災害警報・注意報', headline: '本島中南部では、土砂災害に注意してください。', items: items.map(([code, name, kind, level]) => ({ code, name, kind, status: '継続', level, en: undefined })) })

console.log('--- Japan ---')
// 1. Level 2 advisory from the snapshot (older than the fast feed window), nothing newer
net = { [GSI]: naha, [SNAP]: ok(snapshot({ 471000: parsed(T1, [['4720100', '那覇市', L2, 2]]) })), [FAST]: ok(fastFeed([])) }
let j = await call(26.2124, 127.6809)
eq('Naha: Level 2 advisory from snapshot', [j.status, j.covered, j.alerts.map((a) => [a.level, a.severity, a.title, a.area])], ['ok', ['Japan'], [['yellow', 'watch', 'Level 2 landslide advisory', '那覇市']]])
j = await call(35.6895, 139.6917)
eq('Tokyo: no warning (snapshot present)', [j.status, j.alerts.length], ['ok', 0])

// 2. A newer fast-feed report escalates Naha to Level 4 -> red
net = { [GSI]: naha, [SNAP]: ok(snapshot({ 471000: parsed(T1, [['4720100', '那覇市', L2, 2]]) })),
  [FAST]: ok(fastFeed([entry(T2, 'https://www.data.jma.go.jp/developer/xml/data/a_0_VPWW56_471000.xml')])), 'https://www.data.jma.go.jp/developer/xml/data/a_0': ok(jmaReport({ t: T2, items: [['4720100', '那覇市', L4, '継続']] })) }
j = await call(26.2124, 127.6809)
eq('Naha: newer report raises it to Level 4 (red/extreme)', j.alerts.map((a) => [a.level, a.severity, a.title]), [['red', 'extreme', 'Level 4 landslide danger warning']])

// 3. A newer report cancels it -> no alert, and not an error
net = { [GSI]: naha, [SNAP]: ok(snapshot({ 471000: parsed(T1, [['4720100', '那覇市', L2, 2]]) })),
  [FAST]: ok(fastFeed([entry(T2, 'https://www.data.jma.go.jp/developer/xml/data/a_0_VPWW56_471000.xml')])), 'https://www.data.jma.go.jp/developer/xml/data/a_0': ok(jmaReport({ t: T2, headline: '注意報を解除します。', items: [['4720100', '那覇市', L2, '解除']] })) }
j = await call(26.2124, 127.6809)
eq('Naha: cancelled by a newer report', [j.status, j.alerts.length], ['ok', 0])

// 4. A fast-feed report that is OLDER than the snapshot must not override it
net = { [GSI]: naha, [SNAP]: ok(snapshot({ 471000: parsed(T2, [['4720100', '那覇市', L3, 3]]) }, T2)),
  [FAST]: ok(fastFeed([entry(T1, 'https://www.data.jma.go.jp/developer/xml/data/a_0_VPWW56_471000.xml')])), 'https://www.data.jma.go.jp/developer/xml/data/a_0': ok(jmaReport({ t: T1, items: [['4720100', '那覇市', L2, '継続']] })) }
j = await call(26.2124, 127.6809)
eq('Naha: older fast-feed report ignored, snapshot Level 3 kept (orange)', j.alerts.map((a) => [a.level, a.title]), [['orange', 'Level 3 landslide warning']])

// 5. No snapshot at all and nothing found -> must not claim "all clear"
net = { [GSI]: naha, [SNAP]: bad(404, 'Not Found'), [FAST]: ok(fastFeed([])) }
j = await call(26.2124, 127.6809)
eq('Naha: snapshot missing -> error, not all-clear', [j.status, j.failed], ['error', ['Japan']])

// 6. No snapshot but the fast feed has an active warning -> still shown
net = { [GSI]: naha, [SNAP]: bad(404, 'Not Found'), [FAST]: ok(fastFeed([entry(T2, 'https://www.data.jma.go.jp/developer/xml/data/a_0_VPWW56_471000.xml')])), 'https://www.data.jma.go.jp/developer/xml/data/a_0': ok(jmaReport({ t: T2, items: [['4720100', '那覇市', L2, '発表']] })) }
j = await call(26.2124, 127.6809)
eq('Naha: no snapshot, active warning in fast feed still shown', j.alerts.map((a) => a.level), ['yellow'])

// 7. A point in the Japan bounding box that is not in Japan (Seoul) -> outside
net = { [GSI]: ok({}), [SNAP]: ok(snapshot({})), [FAST]: ok(fastFeed([])) }
j = await call(37.5665, 126.978)
eq('Seoul: not Japan -> outside', [j.status, j.covered], ['outside', []])

// 8. Designated city: Yokohama ward 14104, JMA reports "横浜市北部" (1410011)
net = { [GSI]: naha, [SNAP]: ok(snapshot({ 140000: { ...parsed(T1, [['1410011', '横浜市北部', L2, 2]]), title: '神奈川県土砂災害警報・注意報' } })), [FAST]: ok(fastFeed([])) }
j = await call(35.4437, 139.638)
eq('Yokohama ward: matched to 横浜市北部', j.alerts.map((a) => a.area), ['横浜市北部'])

console.log('--- Taiwan ---')
const NLSC = 'https://api.nlsc.gov.tw/'
const NCDR = 'https://alerts.ncdr.nat.gov.tw/RssAtomFeed.ashx'
const SWCB = 'https://data.moa.gov.tw/'
const place = (cty, town, village = '松山里') => `<?xml version="1.0"?><townVillageItem><ctyCode>A</ctyCode><ctyName>${cty}</ctyName><townCode>A17</townCode><townName>${town}</townName><villageName>${village}</villageName></townVillageItem>`
const NOLAND = '<?xml version="1.0"?><townVillageItem><error><error>NO_LAND</error><message>查無地號</message></error></townVillageItem>'
const feed = (...e) => `<?xml version="1.0"?><feed>${e.join('')}</feed>`
const ent = (id, title, url) => `<entry><id>${id}</id><title>${title}</title><link rel="alternate" href="${url}" /><category term="${title}" /></entry>`
const cap = ({ id, msg = 'Alert', status = 'Actual', area, head = '土石流黃色警戒', sev = 'Moderate', exp = iso(NOW + 6 * 3600e3), polygon = '' }) => `<alert><identifier>${id}</identifier><status>${status}</status><msgType>${msg}</msgType><info><language>zh-TW</language><category>Geo</category><event>土石流</event><severity>${sev}</severity><effective>${iso(NOW - 3600e3)}</effective><expires>${exp}</expires><senderName>水土保持署</senderName><headline>${head}</headline><description>請注意</description><web>https://246.swcb.gov.tw/</web><area><areaDesc>${area}</areaDesc>${polygon ? `<polygon>${polygon}</polygon>` : ''}</area></info></alert>`
const TP = (url) => (url.includes('/121.5654') ? R(place('臺北市', '信義區')) : R(NOLAND))
const base = { [NLSC]: TP, [SWCB]: new Error('timeout') }
const tcall = (country = 'TW') => call(25.033, 121.5654, country)

net = { ...base, [NCDR]: ok(feed(ent('CWA-wind', '強風', 'https://c/wind.cap'), ent('SWCB-debris-1', '土石流', 'https://c/d1.cap'))), 'https://c/d1.cap': ok(cap({ id: 'D1', area: '臺北市信義區' })) }
j = await tcall()
eq('Taipei: debris-flow yellow alert for 信義區', [j.status, j.covered, j.alerts.map((a) => [a.level, a.severity, a.title, a.area, a.source])], ['ok', ['Taiwan'], [['yellow', 'watch', '土石流黃色警戒', '臺北市信義區', '水土保持署, Taiwan']]])

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d2', '土石流', 'https://c/d2.cap'))), 'https://c/d2.cap': ok(cap({ id: 'D2', area: '新北市烏來區' })) }
j = await tcall(); eq('Taipei: alert for another district ignored', j.alerts.length, 0)

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d3', '土石流', 'https://c/d3.cap'))), 'https://c/d3.cap': ok(cap({ id: 'D3', area: '臺北市' , head: '土石流紅色警戒', sev: 'Severe' })) }
j = await tcall(); eq('Taipei: county-wide alert applies, "紅色" -> red/extreme', j.alerts.map((a) => [a.level, a.severity]), [['red', 'extreme']])

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d4', '土石流', 'https://c/d4.cap'))), 'https://c/d4.cap': ok(cap({ id: 'D4', area: '臺北市信義區', msg: 'Cancel' })) }
j = await tcall(); eq('Taipei: cancelled alert ignored', j.alerts.length, 0)

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d5', '土石流', 'https://c/d5.cap'))), 'https://c/d5.cap': ok(cap({ id: 'D5', area: '臺北市信義區', exp: iso(NOW - 3600e3) })) }
j = await tcall(); eq('Taipei: expired alert ignored', j.alerts.length, 0)

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d6', '土石流', 'https://c/d6.cap'))), 'https://c/d6.cap': ok(cap({ id: 'D6', area: '宜蘭縣', polygon: '25.0,121.5 25.1,121.5 25.1,121.6 25.0,121.6 25.0,121.5' })) }
j = await tcall(); eq('Taipei: alert whose polygon contains the point is matched', j.alerts.length, 1)

net = { ...base, [NCDR]: ok(feed(ent('SWCB-d7', '土石流', 'https://c/d7.cap'))), 'https://c/d7.cap': ok(cap({ id: 'D7', area: '台北市信義區' })) }
j = await tcall(); eq('Taipei: 台/臺 spelling variants match', j.alerts.length, 1)

// road closures mention rockfall but are not landslide warnings
net = { ...base, [NCDR]: ok(feed(ent('THB-road', '道路封閉', 'https://c/road.cap'))), 'https://c/road.cap': ok(cap({ id: 'R', area: '臺北市信義區', head: '因坍方道路封閉' })) }
j = await tcall(); eq('Taipei: road-closure notices are not treated as landslide warnings', j.alerts.length, 0)

// NCDR down, no SWCB data -> must not claim all clear
net = { ...base, [NCDR]: bad(429, '{"Warning":"限制存取間隔時間為3秒"}') }
j = await tcall(); eq('Taipei: NCDR rate-limited -> error, not all-clear', [j.status, j.failed], ['error', ['Taiwan']])

// SWCB open data (documented fields) works when reachable
const rows = [
  { AlertType: 'D', DebrisNo: '北縣DF001', County: '臺北市', Town: '信義區', Vill: '松山里', AlertLevel: 'r', LastUpdateDate: '2026-12-22 10:00:00' },
  { AlertType: 'D', DebrisNo: '北縣DF002', County: '臺北市', Town: '信義區', Vill: '其他里', AlertLevel: 'r', LastUpdateDate: '2026-12-22 11:00:00' },
  { AlertType: 'D', DebrisNo: '新北DF9', County: '新北市', Town: '烏來區', Vill: 'x', AlertLevel: 'y', LastUpdateDate: '2026-12-22 11:00:00' },
  { AlertType: 'L', LandslideName: '某崩塌區', County: '臺北市', Town: '信義區', Vill: '松山里', AlertLevel: 'y', LastUpdateDate: '2026-12-22 09:00:00' },
]
net = { [NLSC]: TP, [NCDR]: ok(feed()), [SWCB]: ok(rows) }
j = await tcall()
eq('Taipei: SWCB open data -> red debris-flow (2 streams, village named) + yellow landslide', j.alerts.map((a) => [a.level, a.title, /including your village/.test(a.text), /^2 debris-flow streams/.test(a.text)]), [['red', 'Taiwan debris-flow red alert', true, true], ['yellow', 'Taiwan large-scale landslide yellow alert', true, false]])

// A viewer outside Taiwan: SWCB is not even tried (it only answers from Taiwan), NCDR alerts still work
net = { [NLSC]: TP, [NCDR]: ok(feed()), [SWCB]: ok(rows) }
j = await tcall('LK'); eq('Taipei viewed from Sri Lanka: SWCB skipped', [j.status, j.alerts.length], ['ok', 0])

// NCDR down but SWCB data present -> still shown
net = { [NLSC]: TP, [NCDR]: bad(500, 'x'), [SWCB]: ok(rows) }
j = await tcall(); eq('Taipei: NCDR down but SWCB reachable -> alerts still shown', [j.status, j.alerts.length], ['ok', 2])

// Xiamen (inside the Taiwan bounding box, not Taiwan)
net = { [NLSC]: ok(NOLAND), [NCDR]: ok(feed()), [SWCB]: new Error('x') }
j = await call(24.4798, 118.0894); eq('Xiamen: not Taiwan -> outside', [j.status, j.covered], ['outside', []])

console.log(fails ? `\n${fails} FAILED` : '\nall passed')
process.exit(fails ? 1 : 0)
