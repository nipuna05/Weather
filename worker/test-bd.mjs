// Offline tests for the Bangladesh feed (BMD CAP). fixtures/bmd-rain-cht.xml is the real BMD heavy-rainfall warning of 29 Sep 2026
// (Cox's Bazar, Bandarban, Rangamati, Khagrachhari, Chattogram); its dates are moved to "now" where a test needs an active alert.
// Run: node worker/test-bd.mjs
import { readFileSync } from 'node:fs'
import w from './index.js'
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const NOW = Date.now(), stamp = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, '+00:00')
const REAL = readFileSync(new URL('./fixtures/bmd-rain-cht.xml', import.meta.url), 'utf8')
const live = (x, o = {}) => x.replace(/<cap:effective>.*?<\/cap:effective>/, `<cap:effective>${stamp(o.from ?? NOW - 3600e3)}</cap:effective>`).replace(/<cap:expires>.*?<\/cap:expires>/, `<cap:expires>${stamp(o.until ?? NOW + 86400e3)}</cap:expires>`)
const rss = (...ids) => `<?xml version="1.0"?><rss><channel><title>BMD</title>${ids.map((i) => `<item><title>t ${i}</title><link>https://cap.bmd.gov.bd/api/cap/${i}.xml</link><guid>${i}</guid></item>`).join('')}</channel></rss>`
let net = {}
globalThis.fetch = async (url) => { url = String(url); for (const [p, h] of Object.entries(net)) if (url.startsWith(p)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h } return new Response('x', { status: 404 }) }
const R = (b, st = 200) => new Response(b, { status: st }), ok = (b) => () => R(b)
const NOM = 'https://nominatim.openstreetmap.org/', RSS = 'https://cap.bmd.gov.bd/api/cap/rss.xml', CAP = 'https://cap.bmd.gov.bd/api/cap/'
const where = (cc, o = {}) => ok(JSON.stringify({ address: { country_code: cc, ...o } }))
const call = async (lat, lon) => (await w.fetch(new Request(`https://x/landslide?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })).json()
const brief = (j) => [j.status, j.covered, j.caveats, j.alerts.map((a) => [a.level, a.severity, a.area])]

net = { [NOM]: where('bd', { state: 'Chattogram Division', city: 'Cox\'s Bazar District' }), [RSS]: ok(rss('a')), [CAP + 'a.xml']: ok(live(REAL)) }
let j = await call(21.43, 91.98)
eq("Cox's Bazar: inside the polygon, Severe -> orange", brief(j), ['ok', ['Bangladesh'], ['BD'], [['orange', 'warning', "Cox'S Bazar, Bandarban, Rangamati, Khagrachhari, Chittagong"]]])
eq('Alert text is the landslide sentence, source says it is a rain warning', [j.alerts[0].text, /rain warning/.test(j.alerts[0].source)], ['Due to heavy to very heavy rainfall, temporary waterlogging and landslides may also occur at places over these areas.', true])
net[NOM] = where('bd', { state: 'Chattogram Division', state_district: 'Chattogram District' }); j = await call(22.34, 91.83); eq('Chattogram city: polygon and name both match', j.alerts.length, 1)
net[NOM] = where('bd', { state: 'Chattogram Division', state_district: 'Feni District' }); j = await call(23.0, 91.4); eq('Feni (same division, not in the warning): no alert', j.alerts.length, 0)
net[NOM] = where('bd', { state: 'Chattogram Division', state_district: 'Bandarban Hill District' }); j = await call(22.2, 92.2); eq('Bandarban: polygon match', j.alerts.length, 1)
net[NOM] = where('bd', { state: 'Dhaka Division', state_district: 'Dhaka District' }); j = await call(23.81, 90.41); eq('Dhaka: outside the polygons -> connected, no alert, caveat', brief(j), ['ok', ['Bangladesh'], ['BD'], []])
net[NOM] = where('bd', { state: 'Sylhet Division', state_district: 'Sylhet District' }); j = await call(24.9, 91.87); eq('Sylhet: no alert', j.alerts.length, 0)

net[NOM] = where('bd', { state: 'Chattogram Division', state_district: 'Chattogram District' })
net[CAP + 'a.xml'] = ok(live(REAL, { until: NOW - 60e3, from: NOW - 86400e3 })); j = await call(22.34, 91.83); eq('Expired alert ignored', j.alerts.length, 0)
net[CAP + 'a.xml'] = ok(live(REAL, { from: NOW + 5 * 86400e3, until: NOW + 6 * 86400e3 })); j = await call(22.34, 91.83); eq('Alert starting in 5 days ignored', j.alerts.length, 0)
net[CAP + 'a.xml'] = ok(live(REAL).replace('<cap:status>Actual', '<cap:status>Test')); j = await call(22.34, 91.83); eq('Test status ignored', j.alerts.length, 0)
net[CAP + 'a.xml'] = ok(live(REAL).replace('<cap:msgType>Alert', '<cap:msgType>Cancel')); j = await call(22.34, 91.83); eq('Cancelled alert ignored', j.alerts.length, 0)
net[CAP + 'a.xml'] = ok(live(REAL).replace(/landslides?/gi, 'flooding')); j = await call(22.34, 91.83); eq('Rain warning without any landslide mention is NOT shown', j.alerts.length, 0)
net[CAP + 'a.xml'] = ok(live(REAL).replace('<cap:severity>Severe', '<cap:severity>Moderate')); j = await call(22.34, 91.83); eq('Moderate -> yellow/watch', [j.alerts[0].level, j.alerts[0].severity], ['yellow', 'watch'])
net[CAP + 'a.xml'] = ok(live(REAL).replace('<cap:severity>Severe', '<cap:severity>Extreme')); j = await call(22.34, 91.83); eq('Extreme -> red', j.alerts[0].level, 'red')

// area without polygon: matched by district name (Nominatim names "Chattogram District", alert says "Chittagong")
const nopoly = live(REAL).replace(/<cap:polygon>[\s\S]*?<\/cap:polygon>\s*/g, '')
net = { [NOM]: where('bd', { state: 'Chattogram Division', state_district: 'Bandarban Hill District' }), [RSS]: ok(rss('a')), [CAP + 'a.xml']: ok(nopoly) }
j = await call(21.9, 92.3); eq('No-polygon area matched by district name', j.alerts.length, 1)
net[NOM] = where('bd', { state: 'Sylhet Division', state_district: 'Sylhet District' }); j = await call(24.9, 91.87); eq('No-polygon area: other district not matched', j.alerts.length, 0)

// failures never become "all clear"
net = { [NOM]: where('bd'), [RSS]: ok(rss('a', 'b')), [CAP + 'a.xml']: new Error('down'), [CAP + 'b.xml']: new Response('x', { status: 500 }) }
j = await call(21.43, 91.98); eq('Every CAP unreadable -> error, not all clear', [j.status, j.failed], ['error', ['Bangladesh']])
net = { [NOM]: where('bd'), [RSS]: new Response('x', { status: 503 }) }
j = await call(21.43, 91.98); eq('RSS down -> error', [j.status, j.failed], ['error', ['Bangladesh']])
net = { [NOM]: where('bd'), [RSS]: ok(rss('a', 'b')), [CAP + 'a.xml']: ok(live(REAL)), [CAP + 'b.xml']: new Response('x', { status: 500 }) }
j = await call(22.34, 91.83); eq('One CAP unreadable, another fine -> still shows the alert', [j.status, j.alerts.length], ['ok', 1])

// neighbours: the Bangladesh box also holds Indian and Myanmar ground
net = { [NOM]: where('in', { state: 'Tripura', state_district: 'West Tripura' }), 'https://sachet.ndma.gov.in/': ok('[]'), [RSS]: ok(rss('a')), [CAP + 'a.xml']: ok(live(REAL)) }
j = await call(23.83, 91.28); eq('Agartala (India) is not Bangladesh', [j.covered, j.caveats], [['India'], []])
net[NOM] = where('mm'); j = await call(20.9, 92.4); eq('Myanmar ground inside the box: not covered', [j.status, j.covered], ['outside', []])
net = { [NOM]: new Response('x', { status: 429 }) }; j = await call(23.81, 90.41); eq('Place lookup down -> error, not all clear', [j.status, j.failed], ['error', ['India', 'Bangladesh']]) // the box overlaps India's, so both feeds fail without a place name
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
