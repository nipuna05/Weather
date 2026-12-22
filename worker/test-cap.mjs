// Offline tests for national CAP feeds (worker/cap.js + route /cap). Fixtures are real files fetched 22 Dec 2026:
// cap-mu-mms-en.xml (Mauritius, heavy rain, polygon+circle), cap-bw-met-en.xml (Botswana, status Test), cap-eg-ema-en.xml (Egypt fog, polygon, has a reference),
// hub-rss-ng-nimet.xml (Nigeria RSS list), inmet-ativos.json (Brazil INMET active warnings).
// Run: node worker/test-cap.mjs
import { readFileSync } from 'node:fs'
import w from './index.js'
import { parseRss, parseCap, dropReplaced, matchAlert, inPolygon, inmetAlerts, thin, parsePolygon, parseCircle } from './cap.js'
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const fx = (n) => readFileSync(new URL('./fixtures/' + n, import.meta.url), 'utf8')

const mu = parseCap(fx('cap-mu-mms-en.xml'), { cc: 'mu' })
eq('Mauritius: severity Severe -> warning, event, agency, times with +04:00 offset', [mu.severity, mu.event, mu.agency, mu.from, mu.until], ['warning', 'Heavy rain', 'Mauritius Meteorological Services', '2026-12-22T02:00:00.000Z', '2026-12-22T11:00:00.000Z'])
eq('Mauritius: one polygon (closed ring) and one circle, no "whole country"', [mu.polygons.length, mu.circles, mu.whole], [1, [[-19.8566, 63.41, 64]], false])
eq('Mauritius: advice kept, description kept', [/remain in safe places/.test(mu.instruction), /Heavy Rain Warning is in force in Rodrigues/.test(mu.text)], [true, true])
eq('Test alerts are never shown (Botswana status=Test)', parseCap(fx('cap-bw-met-en.xml'), { cc: 'bw' }), null)
const eg = parseCap(fx('cap-eg-ema-en.xml'), { cc: 'eg' })
eq('Egypt fog: watch, polygon, references parsed to the replaced identifier', [eg.severity, eg.polygons.length, eg.references.length > 0], ['watch', 1, true])
eq('Cancel message returns the identifiers it removes', parseCap('<cap:alert xmlns:cap="x"><cap:identifier>B</cap:identifier><cap:status>Actual</cap:status><cap:msgType>Cancel</cap:msgType><cap:references>a@b,A1,2026-12-18T20:00:00+02:00</cap:references></cap:alert>'), { cancel: true, id: 'B', references: ['A1'] })
eq('dropReplaced removes the replaced alert and the cancel message itself', dropReplaced([{ id: 'cap:A1', references: [] }, { id: 'cap:B', references: ['A1'] }, { id: 'cap:C', references: [] }, { cancel: true, id: 'D', references: [] }]).map((a) => a.id), ['cap:B', 'cap:C'])
eq('Severity Unknown / urgency Past are dropped', [parseCap('<alert><status>Actual</status><msgType>Alert</msgType><info><severity>Unknown</severity><urgency>Immediate</urgency></info></alert>'), parseCap('<alert><status>Actual</status><msgType>Alert</msgType><info><severity>Severe</severity><urgency>Past</urgency></info></alert>')], [null, null])
eq('No prefix (default namespace) works too', parseCap('<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>X</identifier><status>Actual</status><msgType>Alert</msgType><info><language>en</language><severity>Extreme</severity><urgency>Immediate</urgency><event>Cyclone</event><area><areaDesc>All</areaDesc></area></info></alert>').whole, true)
eq('CDATA and entities in text', parseCap('<alert><identifier>X</identifier><status>Actual</status><msgType>Alert</msgType><info><severity>Severe</severity><urgency>Expected</urgency><headline><![CDATA[Rain & wind]]></headline><description>a &amp; b &lt;c&gt;</description></info></alert>').text, 'a & b <c>')
eq('RSS list: 7 CAP links of Nigeria', [parseRss(fx('hub-rss-ng-nimet.xml')).length, /^https:\/\/cap-sources\.s3\.amazonaws\.com\/ng-nimet-en\//.test(parseRss(fx('hub-rss-ng-nimet.xml'))[0].link)], [7, true])
eq('parsePolygon rejects junk and out-of-range; parseCircle', [parsePolygon('1,2 3,4'), parsePolygon('95,10 1,1 2,2'), parseCircle('-19.8566,63.41 64')], [null, null, [-19.8566, 63.41, 64]])

// matching
const inRodrigues = [-19.72, 63.43], farAway = [-20.16, 57.5] // Port Louis, ~600 km west
const during = Date.parse('2026-12-22T08:00:00Z')
eq('Inside the polygon: shown, not broad', ((m) => [!!m, m?.broad])(matchAlert(mu, ...inRodrigues, { country: 'mu', now: during })), [true, false])
eq('Inside the circle but outside the polygon: shown', !!matchAlert(mu, -19.8566, 63.41, { country: 'mu', now: during }), true)
eq('Port Louis (Mauritius island, far from Rodrigues): NOT matched even though same country', matchAlert(mu, ...farAway, { country: 'mu', now: during }), null)
eq('After expiry: nothing', matchAlert(mu, ...inRodrigues, { country: 'mu', now: Date.parse('2026-12-22T12:00:00Z') }), null)
eq('More than 36 h before the start: nothing; within 36 h: heads-up', [Date.parse('2026-12-20T00:00:00Z'), Date.parse('2026-12-21T00:00:00Z')].map((n) => !!matchAlert(mu, ...inRodrigues, { country: 'mu', now: n })), [false, true])
const whole = { id: 'cap:W', cc: 'bw', whole: true, polygons: [], circles: [], from: null, until: '2026-12-30T00:00:00Z' }
eq('No geometry = whole country: matches that country only, flagged broad', [matchAlert(whole, -24.6, 25.9, { country: 'bw', now: during })?.broad, matchAlert(whole, -26.2, 28.0, { country: 'za', now: during })], [true, null])
eq('inPolygon: simple square', [inPolygon(5, 5, [[0, 0], [0, 10], [10, 10], [10, 0]]), inPolygon(15, 5, [[0, 0], [0, 10], [10, 10], [10, 0]])], [true, false])

// Brazil
const br = inmetAlerts(JSON.parse(fx('inmet-ativos.json')))
eq('INMET: every alert has a polygon and a level; Perigo Potencial -> watch', [br.length > 0, br.every((a) => a.polygons.length && a.severity && a.cc === 'br' && a.language === 'pt'), br.some((a) => a.severity === 'watch')], [true, true, true])
eq('INMET: date + hour in Brasilia time (-03:00)', ((a) => [a.from, a.until])(inmetAlerts({ hoje: [{ id_aviso: 1, severidade: 'Perigo', descricao: 'Tempestade', data_inicio: '2026-12-22T00:00:00.000Z', hora_inicio: '09:00', data_fim: '2026-12-22T00:00:00.000Z', hora_fim: '23:59', poligono: '{"type":"Polygon","coordinates":[[[-50,-20],[-50,-19],[-49,-19],[-50,-20]]]}' }] })[0]), ['2026-12-22T12:00:00.000Z', '2026-12-23T02:59:00.000Z'])
eq('INMET: finished (encerrado) or no polygon -> dropped', inmetAlerts({ hoje: [{ id_aviso: 1, severidade: 'Perigo', encerrado: true, poligono: '{"type":"Polygon","coordinates":[[[0,0],[0,1],[1,1],[0,0]]]}' }, { id_aviso: 2, severidade: 'Perigo', poligono: null }] }), [])
eq('GeoJSON is lon,lat; we store lat,lon', inmetAlerts({ hoje: [{ id_aviso: 3, severidade: 'Perigo', data_inicio: '2026-12-22T00:00:00Z', hora_inicio: '00:00', data_fim: '2026-12-22T00:00:00Z', hora_fim: '23:59', poligono: '{"type":"Polygon","coordinates":[[[-50,-20],[-50,-19],[-49,-19],[-50,-20]]]}' }] })[0].polygons[0][0], [-20, -50])
eq('thin: keeps small rings, caps big ones, rounds to 3 decimals', [thin([[1.00041, 2], [1, 3], [2, 3], [1.00041, 2]]).length, thin(Array.from({ length: 2000 }, (_, i) => [i / 10, i / 7]), 400).length <= 400], [4, true])

// the route
let net = {}
globalThis.fetch = async (url) => { url = String(url); for (const [p, h] of Object.entries(net)) if (url.startsWith(p)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h } return new Response('x', { status: 404 }) }
const R = (b, st = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: st })
const NOM = 'https://nominatim.openstreetmap.org/', SNAP = 'https://raw.githubusercontent.com/nipuna05/Weather/data/cap-world.json'
const where = (cc) => () => R({ address: { country_code: cc } })
const nowIso = new Date().toISOString(), soon = new Date(Date.now() + 6 * 3600e3).toISOString()
const live = { ...mu, from: new Date(Date.now() - 3600e3).toISOString(), until: soon }
const snap = (o = {}) => () => R({ generated: nowIso, sources: [{ id: 'mu-mms-en', cc: 'mu', country: 'Mauritius', ok: true }, { id: 'eg-ema-en', cc: 'eg', country: 'Egypt', ok: false, error: 'x' }, { id: 'inmet', cc: 'br', country: 'Brazil', ok: true }], alerts: [live, { ...whole, cc: 'br', until: soon }], ...o })
const call = async (lat, lon) => (await w.fetch(new Request(`https://x/cap?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })).json()
net = { [NOM]: where('mu'), [SNAP]: snap() }
let j = await call(...inRodrigues); eq('Rodrigues: ok, Mauritius covered, one alert, geometry not sent to the app', [j.status, j.covered, j.alerts.length, 'polygons' in j.alerts[0]], ['ok', ['Mauritius'], 1, false])
j = await call(...farAway); eq('Port Louis: covered, no alert (the warning is for Rodrigues only)', [j.status, j.covered, j.alerts.length], ['ok', ['Mauritius'], 0])
net[NOM] = where('br'); j = await call(-23.5, -46.6); eq('Brazil: whole-country alert is flagged broad', [j.status, j.alerts.map((a) => a.broad)], ['ok', [true]])
net[NOM] = where('lk'); j = await call(6.9, 79.85); eq('Sri Lanka: no CAP feed here -> outside, not "all clear"', [j.status, j.covered], ['outside', []])
net[NOM] = where('eg'); j = await call(30.0, 31.2); eq('Egypt feed failed on the last run -> error, not all clear', j.status, 'error')
net[NOM] = where('mu'); net[SNAP] = () => R('x', 404); j = await call(...inRodrigues); eq('Snapshot missing -> error', j.status, 'error')
net[SNAP] = snap({ generated: new Date(Date.now() - 3 * 3600e3).toISOString() }); j = await call(...inRodrigues); eq('Snapshot older than 2 h -> error', j.status, 'error')
net[SNAP] = () => R({ nope: 1 }); j = await call(...inRodrigues); eq('Wrong format -> error', j.status, 'error')
net = { [NOM]: R('x', 429), [SNAP]: snap() }; j = await call(...inRodrigues); eq('Place lookup down -> error, never a false all clear', j.status, 'error')
j = await call('x', 1); eq('Bad request', j.status, 'bad-request')
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
