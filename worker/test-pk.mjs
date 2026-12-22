// Offline tests for the Pakistan feed (NDMA advisories). fixtures/ndma-advisory.txt is the real text of NDMA's advisory of 17 Dec 2026 (pages 1-2).
// Run: node worker/test-pk.mjs
import { readFileSync } from 'node:fs'
import w from './index.js'
import { parseNdma, parseAreas, placeInAreas, ndmaAlerts } from './pakistan.js'
let fails = 0
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const REAL = readFileSync(new URL('./fixtures/ndma-advisory.txt', import.meta.url), 'utf8')
const adv = parseNdma(REAL, 'https://www.ndma.gov.pk/storage/advisories/December2026/6b23d5d121c2f.pdf')
eq('Dates: issued 17 Dec; period 19 Dec 00:00 to 21 Dec 23:59 Pakistan time', [adv.issued, adv.from, adv.to, adv.assumed], ['2026-12-16T19:00:00.000Z', '2026-12-18T19:00:00.000Z', '2026-12-21T18:59:00.000Z', false])
eq('Exactly one impact: the sentence naming areas; the safety checklists are ignored', [adv.impacts.length, /^Moderate to Heavy snowfall\/rainfall may cause road closure due to landslides\/ avalanche/.test(adv.impacts[0].text)], [1, true])
eq('Areas: districts from the brackets, then the regions; the province itself is not a whole-province area', adv.impacts[0].areas, ['Dir', 'Chitral', 'Swat', 'Kohistan', 'Buner', 'Battagram', 'Mansehra', 'Haripur', 'Abbottabad', 'Gilgit-Baltistan', 'Murree', 'Galliyat', 'Kashmir'])
eq('Level: heavy -> yellow', adv.impacts[0].level, 'yellow')
eq('parseAreas', parseAreas('vulnerable areas of upper Khyber Pakhtunkhwa (Dir, Chitral and Swat), Gilgit-Baltistan and Kashmir'), ['Dir', 'Chitral', 'Swat', 'Gilgit-Baltistan', 'Kashmir'])
eq('Advice lines never become impacts', parseNdma('Dated: 17 December 2026 Subject: Rain from 19th to 21st December 2026 Pakistan Meteorological Department x. (i) Avoid parking vehicles in areas vulnerable to landslides. Do not cross roads in Swat and Dir that landslides may block.', 'u').impacts, [])
eq('"very heavy" -> orange', parseNdma('Dated: 17 December 2026 Subject: Rain from 19th to 21st December 2026 Pakistan Meteorological Department a. Heavy to very heavy rainfall may trigger landslides in Swat and Chitral during the forecast period.', 'u').impacts.map((i) => [i.level, i.areas]), [['orange', ['Swat', 'Chitral']]])
eq('No dates in the subject: two days from the issue date, flagged assumed', ((a) => [a.assumed, (Date.parse(a.to) - Date.parse(a.from)) / 86400e3])(parseNdma('Dated: 5 July 2026 Subject: Monsoon rains Pakistan Meteorological Department a. Rain may cause landslides in Swat.', 'u')), [true, 2])
eq('Month crossing: "30th (Night) to 2nd July 2026"', ((a) => [a.from, a.to])(parseNdma('Dated: 28 June 2026 Subject: Monsoon from 30th June (Night) to 2nd July 2026 Pakistan Meteorological Department a. Rain may cause landslides in Swat.', 'u')), ['2026-06-29T19:00:00.000Z', '2026-07-02T18:59:00.000Z'])
eq('Not an advisory (no date, no subject): null', parseNdma('hello', 'u'), null)

const swat = { state: 'Khyber Pakhtunkhwa', state_district: 'Malakand Division', county: 'Swat District' }
const during = Date.parse('2026-12-20T06:00:00Z')
eq('Match by district name: Swat, Upper Dir, Chitral', [swat, { state: 'Khyber Pakhtunkhwa', county: 'Upper Dir District' }, { state: 'Khyber Pakhtunkhwa', county: 'Chitral District' }].map((p) => ndmaAlerts([adv], p, during).length), [1, 1, 1])
eq('Gilgit (state Gilgit-Baltistan), Azad Kashmir (Kashmir), Murree match', [{ state: 'Gilgit-Baltistan', county: 'Gilgit District' }, { state: 'Azad Kashmir', county: 'Muzaffarabad District' }, { state: 'Punjab', county: 'Murree District' }].map((p) => ndmaAlerts([adv], p, during).length), [1, 1, 1])
eq('Not named: Peshawar, Karachi, Quetta, Lahore', [{ state: 'Khyber Pakhtunkhwa', county: 'Peshawar District' }, { state: 'Sindh', county: 'Karachi' }, { state: 'Balochistan', county: 'Quetta District' }, { state: 'Punjab', county: 'Lahore District' }].map((p) => ndmaAlerts([adv], p, during).length), [0, 0, 0, 0])
eq('"Dir" must be a whole word: Director Colony does not match', placeInAreas(['Dir'], { village: 'Director Colony' }), null)
eq('Before the period (2 days early) and after it: nothing', [Date.parse('2026-12-16T06:00:00Z'), Date.parse('2026-12-22T06:00:00Z')].map((n) => ndmaAlerts([adv], swat, n).length), [0, 0])
eq('Starting within 36 h still shows (heads-up)', ndmaAlerts([adv], swat, Date.parse('2026-12-17T20:00:00Z')).length, 1)
const al = ndmaAlerts([adv], swat, during)[0]
eq('Alert shape', [al.level, al.severity, al.source, al.until, al.url, al.language], ['yellow', 'watch', 'NDMA Pakistan (weather advisory that mentions landslides)', '2026-12-21T18:59:00.000Z', 'https://www.ndma.gov.pk/storage/advisories/December2026/6b23d5d121c2f.pdf', 'en'])

// the route
let net = {}
globalThis.fetch = async (url) => { url = String(url); for (const [p, h] of Object.entries(net)) if (url.startsWith(p)) { if (h instanceof Error) throw h; return typeof h === 'function' ? h(url) : h } return new Response('x', { status: 404 }) }
const R = (b, st = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: st })
const NOM = 'https://nominatim.openstreetmap.org/', SNAP = 'https://raw.githubusercontent.com/nipuna05/Weather/data/landslide-pk.json'
const where = (cc, o = {}) => () => R({ address: { country_code: cc, ...o } })
const today = new Date().toISOString().slice(0, 10)
const snap = (o = {}) => () => R({ checked: today, read: 5, advisories: [{ ...adv, from: new Date(Date.now() - 3600e3).toISOString(), to: new Date(Date.now() + 86400e3).toISOString() }], ...o })
const call = async (lat, lon) => (await w.fetch(new Request(`https://x/landslide?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })).json()
net = { [NOM]: where('pk', swat), [SNAP]: snap() }
let j = await call(34.77, 72.36)
eq('Swat: ok, Pakistan covered, caveat PK, one alert', [j.status, j.covered, j.caveats, j.alerts.map((a) => a.level)], ['ok', ['Pakistan'], ['PK'], ['yellow']])
net[NOM] = where('pk', { state: 'Sindh', county: 'Karachi' }); j = await call(25.0, 67.0); eq('Karachi: covered, no alert, caveat returned', [j.status, j.covered, j.alerts.length, j.caveats], ['ok', ['Pakistan'], 0, ['PK']])
net[SNAP] = () => R('x', 404); net[NOM] = where('pk', swat); j = await call(34.77, 72.36); eq('Snapshot missing -> error, not all clear', [j.status, j.failed], ['error', ['Pakistan']])
net[SNAP] = snap({ checked: '2026-12-01' }); j = await call(34.77, 72.36); eq('Snapshot older than 3 days -> error, not all clear', [j.status, j.failed], ['error', ['Pakistan']])
net[SNAP] = () => R({ nope: 1 }); j = await call(34.77, 72.36); eq('Wrong format -> error', j.status, 'error')
net = { [NOM]: where('in', { state: 'Himachal Pradesh', state_district: 'Shimla' }), 'https://sachet.ndma.gov.in/': () => R('[]'), [SNAP]: snap() }
j = await call(31.1, 77.17); eq('Shimla (India, inside the Pakistan box) is India only', j.covered, ['India'])
net = { [NOM]: where('af') }; j = await call(34.5, 69.2); eq('Kabul: not covered', [j.status, j.covered], ['outside', []])
net = { [NOM]: R('x', 429) }; j = await call(34.77, 72.36); eq('Place lookup down -> error', j.status, 'error')
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
