// Offline tests for the /metar route. Records copied from real AWC answers for Sri Lanka (22 Dec 2026); times moved to "now".
// Run: node worker/test-metar.mjs
import w from './index.js'
import { visibilityM, metarStations, metarBox } from './metar.js'
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const NOW = Date.now(), sec = (ms) => Math.floor(ms / 1000)
const rec = (o) => ({ icaoId: 'VCBI', obsTime: sec(NOW - 20 * 60e3), temp: 32, dewp: 23, visib: 4.97, wxString: null, name: 'Katunayake/Bandaranaike Intl, WE, LK', lat: 7.181, lon: 79.884, ...o })
eq('visibility: miles number -> metres', [visibilityM(4.97), visibilityM(0.25), visibilityM(0)], [7998, 402, 0])
eq('visibility: "6+" / "10+" strings', [visibilityM('6+'), visibilityM('10+')], [9656, 16093])
eq('visibility: missing -> null', [visibilityM(undefined), visibilityM(null), visibilityM('')], [null, null, null])
let s = metarStations([rec({}), rec({ obsTime: sec(NOW - 80 * 60e3), visib: 0.2 }), rec({ icaoId: 'VCCC', name: 'Colombo Ratmalana, WE, LK', visib: 0.1, wxString: 'FG', lat: 6.82, lon: 79.89 })], NOW)
eq('Newest report per station; "FG" kept; ", WE, LK" stripped from the name', s.map((x) => [x.id, x.name, x.visM, x.wx]), [['VCBI', 'Katunayake/Bandaranaike Intl', 7998, ''], ['VCCC', 'Colombo Ratmalana', 161, 'FG']])
eq('Reports older than 4 h or from the future are dropped', metarStations([rec({ obsTime: sec(NOW - 5 * 3600e3) }), rec({ icaoId: 'X', obsTime: sec(NOW + 3 * 3600e3) })], NOW), [])
eq('Records without position or id are dropped', metarStations([rec({ lat: undefined }), rec({ icaoId: '' }), null].filter(Boolean), NOW), [])
eq('Not an array -> empty', [metarStations(null, NOW), metarStations({}, NOW)], [[], []])
eq('Box: 150 km around Colombo, clamped at the poles', [metarBox(6.93, 79.85, 150), metarBox(89.9, 0, 250)[2]], [['5.58', '78.49', '8.28', '81.21'], '90.00'])

let net
globalThis.fetch = async (url) => { url = String(url); if (net instanceof Error) throw net; return typeof net === 'function' ? net(url) : net }
const call = async (qs) => { const r = await w.fetch(new Request('https://x/metar?' + qs), { ALLOWED_ORIGINS: '*' }); return r.json() }
let seen = ''
net = (u) => { seen = u; return new Response(JSON.stringify([rec({}), rec({ icaoId: 'VCCC', visib: 0.1, wxString: 'FG', lat: 6.82, lon: 79.89 })])) }
let j = await call('lat=6.93&lon=79.85')
eq('Route: ok, two stations, asks AWC for the box and 3 hours', [j.status, j.stations.map((x) => x.id), /bbox=5\.58,78\.49,8\.28,81\.21/.test(seen), /hours=3/.test(seen)], ['ok', ['VCBI', 'VCCC'], true, true])
net = new Response(null, { status: 204 }); j = await call('lat=0&lon=-140&r=50'); eq('No station in the box (204) -> ok, empty', [j.status, j.stations], ['ok', []])
net = new Response('x', { status: 503 }); j = await call('lat=6.93&lon=79.85'); eq('AWC down -> error, never an empty "all clear"', j.status, 'error')
net = new Error('network'); j = await call('lat=6.93&lon=79.85'); eq('Network failure -> error', j.status, 'error')
j = await call('lat=abc&lon=79'); eq('Bad input', j.status, 'bad-request')
net = (u) => { seen = u; return new Response('[]') }; await call('lat=6.93&lon=79.85&r=99999'); eq('Radius clamped to 250 km', /bbox=4\.68,77\.58,9\.18,82\.12/.test(seen), true)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
