import { analyseHaze, pointAt, upwindPoints, compass } from './hazeCore.js'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))) }
const now = Date.UTC(2026, 11, 22, 11, 30)
const H = (i) => Math.floor(now / 3600e3) * 3600e3 + i * 3600e3
const series = (f, n = 48) => ({ time: Array.from({ length: n }, (_, i) => H(i - 2)), pm: Array.from({ length: n }, (_, i) => f(i - 2)) })
ok('compass', compass(0) === 'N' && compass(45) === 'NE' && compass(225) === 'SW' && compass(359) === 'N' && compass(-10) === 'N', [compass(0), compass(45)])
const p = pointAt(6.93, 79.85, 45, 150)
ok('150 km towards NE of Colombo is up the coast (lat ~7.9, lon ~80.9)', Math.abs(p.lat - 7.9) < 0.3 && Math.abs(p.lon - 80.9) < 0.3, p)
ok('due north 111 km is +1 degree latitude', Math.abs(pointAt(0, 10, 0, 111.19).lat - 1) < 0.01 && Math.abs(pointAt(0, 10, 0, 111.19).lon - 10) < 0.01)
ok('dateline wrap', Math.abs(pointAt(0, 179.5, 90, 200).lon) < 180)
ok('two upwind points', upwindPoints(6.93, 79.85, 45).map((x) => x.km).join() === '150,300')
// Colombo-like: 33 now, evening peak 58, upwind hazy 38
let L = series((i) => (i < 4 ? 33 : i < 6 ? 58 : 30)), U = [{ km: 150, lat: 7.9, lon: 80.9, ...series(() => 38) }, { km: 300, lat: 8.9, lon: 81.9, ...series(() => 41) }]
let a = analyseHaze(L, U, 45, now)
ok('rise to unhealthy found', a && a.level === 'u' && a.cur === 33 && a.peak === 58, a)
ok('origin = the hazier upwind point (300 km, 41)', a.origin && a.origin.km === 300 && a.origin.pm === 41 && a.origin.lat === 8.9, a.origin)
ok('upwind hazy context', a.upNow === 40 && a.upHazy === true && a.from === 'NE', a)
ok('clean upwind: no origin claimed as the source (upHazy false)', analyseHaze(L, [{ km: 150, lat: 1, lon: 1, ...series(() => 8) }], 45, now).upHazy === false)
ok('clean upwind is not claimed hazy', analyseHaze(L, [{ km: 150, ...series(() => 8) }], 45, now).upHazy === false)
ok('no wind info -> no direction', analyseHaze(L, [], null, now).from === null && analyseHaze(L, [], null, now).upNow === null)
ok('clean air: nothing', analyseHaze(series(() => 12), [], null, now) === null)
ok('already hazy and flat: nothing', analyseHaze(series(() => 60), [], null, now) === null)
ok('small rise below the bar: nothing', analyseHaze(series((i) => (i < 4 ? 30 : 40)), [], null, now) === null)
a = analyseHaze(series((i) => (i < 4 ? 20 : 36)), [], null, now)
ok('sensitive level needs 1.5x: 20 -> 36 qualifies', a && a.level === 's', a)
ok('20 -> 29 (below sensitive) nothing', analyseHaze(series((i) => (i < 4 ? 20 : 29)), [], null, now) === null)
ok('peak in the past is ignored', analyseHaze(series((i) => (i === -1 ? 90 : 20)), [], null, now) === null)
ok('peak 40 h ahead is now inside the 5-day look-ahead', analyseHaze(series((i) => (i === 40 ? 90 : 20)), [], null, now)?.peak === 90)
ok('peak beyond 5 days is ignored', analyseHaze(series((i) => (i === 130 ? 90 : 20), 200), [], null, now) === null)
// a range, not an hour: elevated (>= 35.5) from hour 10 to 30, with a 2 h dip in the middle that must not split it
const wide = analyseHaze(series((i) => (i >= 10 && i <= 30 ? (i === 20 ? 70 : i === 18 || i === 19 ? 30 : 45) : 15), 120), [], null, now)
ok('window runs first..last elevated hour, bridging a short dip', wide && wide.startAt === H(10) && wide.endAt === H(30) && wide.peakAt === H(20), wide && [wide.startAt - H(0), wide.endAt - H(0), wide.peakAt - H(0)])
ok('days to arrival rounds up (starts ~10.5 h away -> within 1 day)', wide.withinDays === 1, wide.withinDays)
const later = analyseHaze(series((i) => (i >= 60 && i <= 80 ? 60 : 15), 120), [], null, now)
ok('arrives in ~2.5 days -> within 3 days', later.withinDays === 3 && later.startAt === H(60), later)
const already = analyseHaze(series((i) => (i >= -2 && i <= 6 ? (i < 1 ? 20 : 60) : 15), 60), [], null, now)
ok('already rising: starts now, within 1 day', already && already.startAt >= now - 1 && already.withinDays === 1, already)
// upwind air is judged in the 12 h BEFORE the peak (it takes hours to travel), not at "now"
const late = analyseHaze(series((i) => (i < 5 ? 33 : i < 60 ? 20 : 60), 120), [{ km: 150, lat: 1, lon: 1, ...series((i) => (i >= 50 && i <= 58 ? 70 : 10), 120) }], 45, now, H(60))
ok('upwind pulse before a day-2.5 peak is seen as the origin', late && late.upHazy && late.origin.pm === 70, late)
ok('same upwind pulse is ignored when judged at now', analyseHaze(series((i) => (i < 5 ? 33 : i < 60 ? 20 : 60), 120), [{ km: 150, lat: 1, lon: 1, ...series((i) => (i >= 50 && i <= 58 ? 70 : 10), 120) }], 45, now).upHazy === false)
const withVis = { ...L, vis: L.time.map((_, i) => (i === 7 ? 2800 : 20000)) }
a = analyseHaze(withVis, [], null, now)
ok('visibility under 5 km noted with time', a.visKm === 2.8 && a.visAt === L.time[7], a)
ok('good visibility not mentioned', analyseHaze({ ...L, vis: L.time.map(() => 20000) }, [], null, now).visKm === null)
ok('missing data -> null, no throw', analyseHaze({ time: [], pm: [] }, [], null, now) === null && analyseHaze({ time: L.time, pm: L.time.map(() => null) }, [], null, now) === null)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
