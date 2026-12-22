// Offline tests for the "around you" hazards. Run: node src/lib/nearbyCore.test.mjs
import { deriveAround, pickNearby, kmBetween } from './nearbyCore.js'
let fails = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`) }
const NOW = Date.parse('2026-12-22T10:00:00Z'), OFF = 19800 // UTC+5:30
const hrs = Array.from({ length: 48 }, (_, i) => new Date(NOW - 10 * 3600e3 + i * 3600e3 + OFF * 1000).toISOString().slice(0, 16)) // local-time strings, from 10 h ago
const mk = (o = {}) => ({ utc_offset_seconds: OFF, hourly: { time: hrs, visibility: hrs.map(() => 24000), relative_humidity_2m: hrs.map(() => 70), weather_code: hrs.map(() => 1), precipitation: hrs.map(() => 0), wind_gusts_10m: hrs.map(() => 20), ...o } })
const at = (h) => 10 + h // index of the hour that starts h hours after NOW
const set = (arr, from, to, v) => arr.map((x, i) => (i >= from && i < to ? v : x))
const P = (name, d) => ({ name, lat: 7, lon: 80, d })
const places = [P('Gampaha', 25), P('Kandy', 95), P('Galle', 110)]

eq('Calm day: nothing', deriveAround(places, [mk(), mk(), mk()], NOW), [])
// fog
let s = [mk({ visibility: set(hrs.map(() => 24000), at(15), at(21), 300), relative_humidity_2m: set(hrs.map(() => 70), at(15), at(21), 97) }), mk(), mk()]
let r = deriveAround(places, s, NOW)
eq('Dense fog (min 300 m for 6 h) at Gampaha: warning, 300 m', r.map((x) => [x.hazard, x.severity, x.val, x.places.map((p) => p.name), x.d]), [['fog', 'warning', 300, ['Gampaha'], 25]])
eq('Fog window runs 15 h to 21 h from now', [(r[0].from - NOW) / 3600e3, (r[0].to - NOW) / 3600e3], [15, 21])
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(5), 150), relative_humidity_2m: hrs.map(() => 99) }), mk(), mk()]
eq('150 m -> extreme', deriveAround(places, s, NOW)[0].severity, 'extreme')
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(5), 800), relative_humidity_2m: hrs.map(() => 99) }), mk(), mk()]
eq('800 m -> watch', deriveAround(places, s, NOW)[0].severity, 'watch')
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(3), 100), relative_humidity_2m: hrs.map(() => 99) }), mk(), mk()]
eq('A single foggy hour is ignored', deriveAround(places, s, NOW), [])
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(6), 300), relative_humidity_2m: hrs.map(() => 50) }), mk(), mk()]
eq('Low visibility in dry air (haze/dust) is not fog', deriveAround(places, s, NOW), [])
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(6), 300), relative_humidity_2m: hrs.map(() => 50), weather_code: set(hrs.map(() => 1), at(2), at(6), 45) }), mk(), mk()]
eq('Weather code 45 (fog) counts even without the humidity reading', deriveAround(places, s, NOW).length, 1)
s = [mk({ visibility: set(hrs.map(() => 24000), at(2), at(6), 300), relative_humidity_2m: hrs.map(() => 99), weather_code: set(hrs.map(() => 1), at(2), at(6), 65) }), mk(), mk()]
eq('Heavy rain cutting visibility is not fog', deriveAround(places, s, NOW), [])
s = [mk({ visibility: set(hrs.map(() => 24000), at(0), at(3), 200), relative_humidity_2m: hrs.map(() => 99) }), mk(), mk()]
s[0].hourly.visibility = set(hrs.map(() => 24000), 0, 4, 100) // fog that ended 6 h ago (indices 0-3 are 10..7 h ago)
eq('Fog that already ended is ignored', deriveAround(places, s, NOW), [])
s = [mk({ visibility: set(hrs.map(() => 24000), at(40), at(46), 100), relative_humidity_2m: hrs.map(() => 99) }), mk(), mk()]
eq('Fog beyond the 36 h horizon is ignored', deriveAround(places, s, NOW), [])
// grouping and ordering
const fog = (a, b, v) => mk({ visibility: set(hrs.map(() => 24000), at(a), at(b), v), relative_humidity_2m: hrs.map(() => 98) })
r = deriveAround(places, [fog(3, 8, 900), fog(2, 6, 400), fog(5, 9, 450)], NOW)
eq('Three places, one grouped message, worst severity, nearest first', [r.length, r[0].severity, r[0].places.map((p) => p.name), r[0].val, (r[0].from - NOW) / 3600e3, (r[0].to - NOW) / 3600e3], [1, 'warning', ['Gampaha', 'Kandy', 'Galle'], 400, 2, 9])
// rain
s = [mk(), mk({ precipitation: set(hrs.map(() => 0), at(2), at(14), 10) }), mk()]
eq('120 mm in 12 h at Kandy: warning', deriveAround(places, s, NOW).map((x) => [x.hazard, x.severity, x.val, x.places[0].name]), [['rain', 'warning', 120, 'Kandy']])
s = [mk({ precipitation: hrs.map(() => 1) }), mk(), mk()]
eq('1 mm/h all day (24 mm) is not heavy rain', deriveAround(places, s, NOW), [])
s = [mk({ precipitation: set(hrs.map(() => 0), at(1), at(5), 15) }), mk(), mk()]
eq('60 mm in 4 h: watch', deriveAround(places, s, NOW)[0].severity, 'watch')
// gusts
s = [mk(), mk(), mk({ wind_gusts_10m: set(hrs.map(() => 20), at(7), at(8), 95) })]
eq('95 km/h gust at Galle: extreme', deriveAround(places, s, NOW).map((x) => [x.hazard, x.severity, x.val]), [['gust', 'extreme', 95]])
eq('65 km/h: warning, 55: watch, 45: none', [65, 55, 45].map((g) => deriveAround(places, [mk({ wind_gusts_10m: set(hrs.map(() => 20), at(3), at(4), g) }), mk(), mk()], NOW)[0]?.severity ?? null), ['warning', 'watch', null])
// robustness
eq('Missing data for a place is skipped', deriveAround(places, [null, { hourly: {} }, fog(2, 6, 300)], NOW).map((x) => x.places.map((p) => p.name)), [['Galle']])
eq('Missing fields do not throw', deriveAround([P('A', 1)], [{ utc_offset_seconds: 0, hourly: { time: hrs.slice(0, 5) } }], NOW), [])
// choosing places
const C = (city, lat, lon, country = 'Sri Lanka') => ({ city, lat, lon, country })
const cities = [C('Colombo', 6.93, 79.85), C('Dehiwala', 6.85, 79.87), C('Negombo', 7.21, 79.84), C('Gampaha', 7.09, 79.99), C('Kandy', 7.29, 80.63), C('Galle', 6.03, 80.22), C('Chennai', 13.08, 80.27, 'India'), C('Jaffna', 9.66, 80.02), C('Kalutara', 6.58, 79.96)]
const near = pickNearby({ lat: 6.93, lon: 79.85 }, cities, 'Sri Lanka', { n: 5 })
eq('Nearest cities, at least 30 km apart; the place itself, a neighbour 9 km away and Negombo (20 km from Gampaha) are dropped', near.map((p) => p.name), ['Gampaha', 'Kalutara', 'Kandy', 'Galle', 'Jaffna'])
eq('Other countries come after the same country', pickNearby({ lat: 9.9, lon: 80.0 }, cities, 'Sri Lanka', { n: 3, maxKm: 600 }).map((p) => p.name), ['Jaffna', 'Kandy', 'Negombo'])
eq('Haversine Colombo-Kandy about 95 km', Math.round(kmBetween(6.93, 79.85, 7.29, 80.63)), 95)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
