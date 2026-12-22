import { parseCad, mergeSpace, diameterM, spaceUrl, SPACE_QUERIES } from './space.js'
import { readFileSync } from 'node:fs'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))) }
const F = ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h', 'fullname']
const row = (des, cd, dist, h, name) => [des, '3', '2461398.28', cd, String(dist), '0', '0', '5.98', '5.9', '< 00:01', h, name ?? `   (${des})`]
const a = parseCad({ fields: F, data: [row('2026 XP5', '2027-Jan-03 14:05', 0.00558762575218712, '25.525'), row('2020 G1', '2027-Jan-30 22:41', 0.466, null, '  2020 G1 (comet)')] }, 'asteroid')
ok('two rows parsed', a.length === 2, a)
ok('UTC time', a[0].when === Date.UTC(2027, 0, 3, 14, 5), a[0].when)
ok('lunar distance', a[0].distLd === 2.2, a[0].distLd)
ok('km', a[0].distKm === Math.round(0.00558762575218712 * 149597870.7), a[0].distKm)
ok('name keeps designation', a[0].name === '2026 XP5', a[0].name)
ok('no H -> no size', a[1].sizeM === null && a[1].h === null, a[1])
ok('size from H=22 about 140 m', Math.abs(diameterM(22) - 140) < 30, diameterM(22))
ok('size from H=25 about 35 m', diameterM(25) > 25 && diameterM(25) < 60, diameterM(25))
ok('comet has no size', parseCad({ fields: F, data: [row('300P', '2027-Oct-23 01:00', 0.237, '12')] }, 'comet')[0].sizeM === null)
ok('bad rows dropped', parseCad({ fields: F, data: [row('', '2027-Jan-03 14:05', 0.1, '20'), row('X', 'garbage', 0.1, '20'), row('Y', '2027-Jan-03 14:05', 'abc', '20')] }, 'asteroid').length === 0)
ok('no data / bad json', parseCad({ count: 0 }, 'asteroid').length === 0 && parseCad(null, 'comet').length === 0 && parseCad({ fields: F, data: 'x' }, 'comet').length === 0)
const now = Date.UTC(2026, 11, 22)
const m = mergeSpace([a.slice(0, 1), a.slice(0, 1), [{ id: 'old', when: now - 3 * 864e5 }, { id: 'recent', when: now - 3600e3 }]], now)
ok('dedupe + drop past, keep last 6 h', m.length === 2 && m[0].id === 'recent', m.map((x) => x.id))
ok('urls', SPACE_QUERIES.length === 3 && spaceUrl(SPACE_QUERIES[2]).includes('kind=c') && spaceUrl(SPACE_QUERIES[0]).includes('date-max=%2B30'), spaceUrl(SPACE_QUERIES[0]))
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
