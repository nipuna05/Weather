// Offline tests for the Nepal landslide feed (BIPAD portal), with mocked network answers.
// Record layout copied from the two real landslide alerts in the portal's archive (2019); times are moved to "now" where a test needs an active alert.
// Run: node worker/test-np.mjs
import w from './index.js'
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const NOW = Date.now(), iso = (ms) => new Date(ms).toISOString()
const sq = (lon, lat, d) => [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]
const alert = (o) => ({ id: 11, title: 'Landslide in langtang', wards: [], affectedDemography: {}, point: null, source: 'other', description: 'Landslide in langtang', verified: true, public: true,
  startedOn: iso(NOW - 3600e3), expireOn: iso(NOW + 5 * 86400e3), polygon: { type: 'MultiPolygon', coordinates: [[sq(85.7, 28.2, 0.1)]] }, hazard: 17, event: null, ...o })
let net = {}
globalThis.fetch = async (url) => { url = String(url); for (const [p, h] of Object.entries(net)) if (url.startsWith(p)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h } return new Response('not mocked ' + url, { status: 599 }) }
const R = (b, st = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: st })
const ok = (b) => () => R(b), bad = (st) => () => R('x', st)
const NOM = 'https://nominatim.openstreetmap.org/', BIP = 'https://bipadportal.gov.np/'
const where = (cc, state = 'Bagmati Province') => ok({ address: { country_code: cc, state } })
const bip = (...results) => ok({ count: results.length, next: null, results })
const call = async (lat, lon) => (await w.fetch(new Request(`https://x/landslide?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })).json()

net = { [NOM]: where('np'), [BIP]: bip(alert({})) }
let j = await call(28.2, 85.7)
eq('Langtang: point inside the alert polygon', [j.status, j.covered, j.caveats, j.alerts.map((a) => [a.level, a.severity, a.title, a.source])], ['ok', ['Nepal'], ['NP'], [['orange', 'warning', 'Landslide in langtang', 'BIPAD Portal (Government of Nepal)']]])
j = await call(27.7, 85.3); net[NOM] = where('np')
eq('Kathmandu: outside the polygon, feed connected, no alert, caveat returned', [j.status, j.alerts.length, j.caveats], ['ok', 0, ['NP']])

// polygon with a hole
net = { [NOM]: where('np'), [BIP]: bip(alert({ polygon: { type: 'MultiPolygon', coordinates: [[sq(85.7, 28.2, 0.3), sq(85.7, 28.2, 0.1)]] } })) }
j = await call(28.2, 85.7); eq('Inside the hole of a polygon: not affected', j.alerts.length, 0)
j = await call(28.2, 85.9); eq('Inside the polygon ring outside the hole: affected', j.alerts.length, 1)

// expired (as in the real archive: 2019)
net = { [NOM]: where('np'), [BIP]: bip(alert({ startedOn: '2019-03-03T12:34:07+05:45', expireOn: '2019-03-09T17:10:51+05:45' })) }
j = await call(28.2, 85.7); eq('Alert that expired in 2019 is ignored', j.alerts.length, 0)
// not yet started / not public / not verified / other hazard
net = { [NOM]: where('np'), [BIP]: bip(alert({ startedOn: iso(NOW + 3 * 86400e3) }), alert({ id: 2, public: false }), alert({ id: 3, verified: false }), alert({ id: 4, hazard: 11 })) }
j = await call(28.2, 85.7); eq('Future, non-public, unverified and non-landslide alerts are ignored', j.alerts.length, 0)

// point-only alert (like "Landslide at parbat"): within 10 km
net = { [NOM]: where('np'), [BIP]: bip(alert({ id: 19, title: 'Landslide at parbat', polygon: null, point: { type: 'Point', coordinates: [83.6987, 28.178] } })) }
j = await call(28.2, 83.75); eq('Point-only alert: 6 km away is affected', j.alerts.map((a) => a.title), ['Landslide at parbat'])
j = await call(28.5, 83.7); eq('Point-only alert: 35 km away is not', j.alerts.length, 0)

// no expiry given
net = { [NOM]: where('np'), [BIP]: bip(alert({ expireOn: null }), alert({ id: 5, expireOn: null, startedOn: iso(NOW - 20 * 86400e3) })) }
j = await call(28.2, 85.7); eq('No expiry: used only when it started within a week', j.alerts.map((a) => a.id), ['bipad-11'])

// inside the Nepal box but not Nepal (Gorakhpur, India): India feed answers, Nepal feed does not claim it
net = { [NOM]: where('in', 'Uttar Pradesh'), [BIP]: bip(alert({})), 'https://sachet.ndma.gov.in/': ok([]) }
j = await call(26.76, 83.37); eq('Gorakhpur (India, inside the Nepal box): India only, no Nepal caveat', [j.covered, j.caveats], [['India'], []])
// India feed still works near the border and does not claim Nepal
net = { [NOM]: where('np'), [BIP]: bip(), 'https://sachet.ndma.gov.in/': ok([]) }
j = await call(27.7, 85.3); eq('Kathmandu: Nepal only (India skips it)', j.covered, ['Nepal'])

// one place lookup per request, shared by the India and Nepal feeds
let nomCalls = 0
net = { [NOM]: () => { nomCalls++; return R({ address: { country_code: 'np' } }) }, [BIP]: bip(), 'https://sachet.ndma.gov.in/': ok([]) }
await call(27.7, 85.3); eq('A single Nominatim lookup serves both feeds', nomCalls, 1)

// failures must not look like "no warning"
net = { [NOM]: where('np'), [BIP]: bad(503) }
j = await call(28.2, 85.7); eq('BIPAD down -> error, not all-clear', [j.status, j.failed], ['error', ['Nepal']])
net = { [NOM]: where('np'), [BIP]: ok({ detail: 'nope' }) }
j = await call(28.2, 85.7); eq('Unexpected BIPAD answer -> error', j.status, 'error')

// Nepal's capital is outside every other feed
net = { [NOM]: where('lk'), [BIP]: bip() }
j = await call(6.93, 79.85); eq('Colombo: outside', j.status, 'outside')
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
