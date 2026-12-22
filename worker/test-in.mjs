// Offline tests for the India landslide feed (NDMA Sachet + Nominatim), with mocked network answers.
// Records use the field layout of real Sachet alerts (captured 2026-12-22); only the disaster type is changed to a landslide, because none was active.
// Run: node worker/test-in.mjs
import w from './index.js'

let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }

const ist = (ms) => { const d = new Date(ms + 5.5 * 3600e3), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], p = (n) => String(n).padStart(2, '0')
  return `${D[d.getUTCDay()]} ${M[d.getUTCMonth()]} ${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} IST ${d.getUTCFullYear()}` }
const NOW = Date.now()
const rec = (o) => ({ severity: 'ALERT', identifier: 1797931980038013, effective_start_time: ist(NOW - 3600e3), effective_end_time: ist(NOW + 20 * 3600e3), disaster_type: 'Landslide', area_description: '', severity_level: 'Possible', type: 0, actual_lang: 'en', warning_message: '', disseminated: 'false', severity_color: 'orange', alert_source: 'GSI Kolkata', centroid: '88.2,27.0', area_covered: '3000', ...o })

let net = {}
globalThis.fetch = async (url) => {
  url = String(url)
  for (const [prefix, h] of Object.entries(net)) if (url.startsWith(prefix)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h }
  return new Response('not mocked: ' + url, { status: 599 })
}
const R = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const ok = (b) => () => R(b)
const NOM = 'https://nominatim.openstreetmap.org/'
const SAC = 'https://sachet.ndma.gov.in/'
const addr = (state, state_district, county, cc = 'in') => ok({ address: { state, state_district, county, country_code: cc } })
let nomCalls = 0
const call = async (lat, lon) => { const j = await (await w.fetch(new Request(`https://x/landslide?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })).json(); return j }

// Darjeeling (West Bengal)
const darj = (url) => { nomCalls++; return R({ address: { state: 'West Bengal', state_district: 'Darjeeling', county: 'Darjeeling Pulbazar', country_code: 'in' } }) }
net = { [NOM]: darj, [SAC]: ok([rec({ area_description: '2 districts of West Bengal', warning_message: 'Landslide is likely to occur over Darjeeling, Kalimpong in next 24 hours.', severity_color: 'red', severity: 'HIGH', severity_level: 'Likely' })]) }
let j = await call(27.04, 88.26)
eq('Darjeeling: district named only in the message', [j.status, j.covered, j.alerts.map((a) => [a.level, a.severity, a.title, a.source])], ['ok', ['India'], [['red', 'extreme', 'Landslide red alert (likely)', 'GSI Kolkata, India (NDMA Sachet)']]])
eq('  ...times converted from IST', [j.alerts[0].from?.endsWith('Z'), Date.parse(j.alerts[0].until) > NOW], [true, true])

net = { [NOM]: darj, [SAC]: ok([rec({ area_description: 'Darjeeling district of West Bengal', warning_message: 'Landslide possible over Darjeeling.' })]) }
j = await call(27.04, 88.26); eq('Darjeeling: district named in the area text (orange/warning)', j.alerts.map((a) => [a.level, a.severity]), [['orange', 'warning']])

net = { [NOM]: ok({ address: { state: 'West Bengal', state_district: 'Darjiling', country_code: 'in' } }), [SAC]: ok([rec({ area_description: '1 district of West Bengal', warning_message: 'Landslide over Darjeeling.' })]) }
j = await call(27.04, 88.26); eq('Spelling variants: Darjiling matches Darjeeling', j.alerts.length, 1)

// same district name in another state must not match
net = { [NOM]: addr('Chhattisgarh', 'Bilaspur', 'Bilaspur'), [SAC]: ok([rec({ area_description: 'Bilaspur district of Himachal Pradesh', warning_message: 'Landslide likely over Bilaspur.' })]) }
j = await call(22.08, 82.15); eq('Bilaspur (Chhattisgarh) is not Bilaspur (Himachal Pradesh)', [j.status, j.alerts.length], ['ok', 0])
net = { [NOM]: addr('Himachal Pradesh', 'Bilaspur', 'Bilaspur'), [SAC]: ok([rec({ area_description: 'Bilaspur district of Himachal Pradesh', warning_message: 'Landslide likely over Bilaspur.' })]) }
j = await call(31.33, 76.76); eq('Bilaspur (Himachal Pradesh) matches', j.alerts.length, 1)

// other places in the same state / other hazards / old alerts
net = { [NOM]: darj, [SAC]: ok([rec({ area_description: 'Kalimpong district of West Bengal', warning_message: 'Landslide over Kalimpong.' })]) }
j = await call(27.04, 88.26); eq('Another district of the same state: no alert', j.alerts.length, 0)
net = { [NOM]: darj, [SAC]: ok([rec({ disaster_type: 'Avalanche', area_description: 'Darjeeling district of West Bengal', warning_message: 'Avalanche over Darjeeling.' }), rec({ disaster_type: 'Dense Fog', area_description: 'Darjeeling district of West Bengal', warning_message: 'Dense fog over Darjeeling.' }), rec({ disaster_type: 'Heavy Rain', area_description: 'Darjeeling district of West Bengal', warning_message: 'Heavy rain over Darjeeling may trigger landslides.' })]) }
j = await call(27.04, 88.26); eq('Avalanche, fog and rain warnings are not landslide warnings', j.alerts.length, 0)
net = { [NOM]: darj, [SAC]: ok([rec({ area_description: 'Darjeeling district of West Bengal', warning_message: 'Landslide over Darjeeling.', effective_end_time: ist(NOW - 3600e3) })]) }
j = await call(27.04, 88.26); eq('Expired alert ignored', j.alerts.length, 0)

// statewide
net = { [NOM]: addr('Sikkim', 'Gangtok', 'Gangtok'), [SAC]: ok([rec({ area_description: 'Sikkim', warning_message: 'Landslide possible over Sikkim.' })]) }
j = await call(27.33, 88.61); eq('State-wide alert applies to every district of the state', j.alerts.length, 1)

// spelling variant of the state
net = { [NOM]: addr('Odisha', 'Koraput', 'Koraput'), [SAC]: ok([rec({ area_description: 'Koraput district of Orissa', warning_message: 'Landslide over Koraput.' })]) }
j = await call(18.81, 82.71); eq('State alias (Orissa = Odisha)', j.alerts.length, 1)

// outside India
nomCalls = 0
net = { [NOM]: () => { nomCalls++; return R({}) }, [SAC]: ok([]) }
j = await call(6.93, 79.85); eq('Colombo: skipped without any lookup', [j.status, nomCalls], ['outside', 0])
net = { [NOM]: addr('Bagmati', 'Kathmandu', 'Kathmandu', 'np'), [SAC]: ok([]), 'https://bipadportal.gov.np/': ok({ results: [] }) }
j = await call(27.7, 85.3); eq('Kathmandu (inside the India box, not India): India does not claim it, Nepal does', j.covered, ['Nepal'])

// failures must not look like "no warning"
net = { [NOM]: darj, [SAC]: bad() }
function bad() { return () => R('err', 503) }
j = await call(27.04, 88.26); eq('Sachet down -> error, not all-clear', [j.status, j.failed], ['error', ['India']])
net = { [NOM]: bad(), [SAC]: ok([]) }
j = await call(27.04, 88.26); eq('Place lookup down -> error, not all-clear (Darjeeling is also inside the Nepal box, so both feeds report it)', [j.status, j.failed], ['error', ['India', 'Nepal']])

console.log(fails ? `\n${fails} FAILED` : '\nall passed')
process.exit(fails ? 1 : 0)
